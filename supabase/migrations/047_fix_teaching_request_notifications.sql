-- ============================================================================
-- Academio Database Migration
-- Version: 047
-- Description: Fix public.notifications INSERT column/constraint mismatches in
--              request_subject_teacher_assignment and respond_to_teaching_request
--              (introduced in 041_enforce_single_subject_allocation.sql).
--              Restores actual schema columns (recipient_id, title, message,
--              type, severity, related_record_type, related_record_id,
--              classroom_id, subject_id, college_id) and controlled trigger
--              bypass (academio.teaching_request_rpc) while preserving all
--              041 single-subject allocation locking, authorization, and
--              security-definer invariants.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Fix request_subject_teacher_assignment notification INSERT
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_subject_teacher_assignment(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_teacher_id uuid
)
RETURNS public.subject_teacher_assignment_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id         uuid;
    v_caller_role       text;
    v_caller_name       text;
    v_classroom_name    text;
    v_classroom_college text;
    v_subject_code      text;
    v_subject_name      text;
    v_teacher_role      text;
    v_teacher_status    text;
    v_teacher_college   text;
    v_existing          public.subject_teacher_assignment_requests;
    v_result            public.subject_teacher_assignment_requests;
BEGIN
    v_caller_id   := (SELECT auth.uid());
    v_caller_role := COALESCE(public.current_app_role(), '');

    IF v_caller_role <> 'admin' AND NOT public.is_class_teacher_of(p_classroom_id) THEN
        RAISE EXCEPTION 'Access denied. Only administrators or the assigned class teacher can request subject allotments.';
    END IF;

    -- Serialize concurrent allotment mutations for this classroom
    SELECT name, college_id
    INTO v_classroom_name, v_classroom_college
    FROM public.classrooms
    WHERE id = p_classroom_id AND status = 'active'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active classroom with ID % not found.', p_classroom_id;
    END IF;

    IF NOT public.is_authorized_for_college(v_classroom_college) THEN
        RAISE EXCEPTION 'Access denied. Target classroom belongs to another college tenant.';
    END IF;

    SELECT code, name INTO v_subject_code, v_subject_name
    FROM public.subjects
    WHERE id = p_subject_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Subject with ID % not found.', p_subject_id;
    END IF;

    SELECT role, status, college
    INTO v_teacher_role, v_teacher_status, v_teacher_college
    FROM public.profiles
    WHERE id = p_teacher_id;

    IF v_teacher_role IS NULL THEN
        RAISE EXCEPTION 'Teacher profile with ID % not found.', p_teacher_id;
    END IF;

    IF v_teacher_status <> 'active' THEN
        RAISE EXCEPTION 'Cannot assign suspended or inactive teacher.';
    END IF;

    IF v_teacher_role NOT IN ('subject_teacher', 'class_teacher') THEN
        RAISE EXCEPTION 'Assigned user must be a subject_teacher or class_teacher (current role: %).', v_teacher_role;
    END IF;

    IF v_teacher_college IS NOT NULL AND v_classroom_college IS NOT NULL AND v_teacher_college <> v_classroom_college THEN
        RAISE EXCEPTION 'Access denied. Teacher belongs to a different college tenant.';
    END IF;

    SELECT display_name INTO v_caller_name
    FROM public.profiles
    WHERE id = v_caller_id;

    -- Cancel any OTHER pending requests for this classroom + subject (1 pending max)
    UPDATE public.subject_teacher_assignment_requests
    SET status = 'cancelled',
        updated_at = now()
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id <> p_teacher_id
      AND status = 'pending';

    -- If already accepted in subject_teacher_assignments for this exact triple, reuse without duplicating
    IF EXISTS (
        SELECT 1
        FROM public.subject_teacher_assignments
        WHERE classroom_id = p_classroom_id
          AND subject_id = p_subject_id
          AND teacher_id = p_teacher_id
    ) THEN
        SELECT * INTO v_existing
        FROM public.subject_teacher_assignment_requests
        WHERE classroom_id = p_classroom_id
          AND subject_id = p_subject_id
          AND teacher_id = p_teacher_id
          AND status = 'accepted'
        ORDER BY requested_at DESC
        LIMIT 1;

        IF FOUND THEN
            RETURN v_existing;
        END IF;

        INSERT INTO public.subject_teacher_assignment_requests (
            classroom_id, subject_id, teacher_id,
            status, requested_by, requested_at, responded_at, updated_at
        ) VALUES (
            p_classroom_id, p_subject_id, p_teacher_id,
            'accepted', v_caller_id, now(), now(), now()
        )
        RETURNING * INTO v_result;
        RETURN v_result;
    END IF;

    -- Reuse existing pending request for this exact triple
    SELECT * INTO v_existing
    FROM public.subject_teacher_assignment_requests
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id = p_teacher_id
      AND status = 'pending'
    ORDER BY requested_at DESC
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
        UPDATE public.subject_teacher_assignment_requests
        SET updated_at = now()
        WHERE id = v_existing.id
        RETURNING * INTO v_result;
        RETURN v_result;
    END IF;

    INSERT INTO public.subject_teacher_assignment_requests (
        classroom_id,
        subject_id,
        teacher_id,
        status,
        requested_by,
        requested_at,
        updated_at
    ) VALUES (
        p_classroom_id,
        p_subject_id,
        p_teacher_id,
        'pending',
        v_caller_id,
        now(),
        now()
    )
    RETURNING * INTO v_result;

    -- Notify target teacher using actual public.notifications schema
    PERFORM set_config('academio.teaching_request_rpc', 'true', true);
    INSERT INTO public.notifications (
        recipient_id,
        title,
        message,
        type,
        severity,
        related_record_type,
        related_record_id,
        classroom_id,
        subject_id,
        college_id
    ) VALUES (
        p_teacher_id,
        'New Subject Teaching Request',
        format(
            '%s requested you to teach %s (%s) for %s. Please accept or reject in Teaching Requests.',
            COALESCE(v_caller_name, 'Academic Coordinator'),
            COALESCE(v_subject_name, 'Subject'),
            COALESCE(v_subject_code, ''),
            COALESCE(v_classroom_name, 'Classroom')
        ),
        'system',
        'normal',
        'subject',
        v_result.id,
        p_classroom_id,
        p_subject_id,
        COALESCE(v_classroom_college, 'all')
    );
    PERFORM set_config('academio.teaching_request_rpc', '', true);

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.request_subject_teacher_assignment(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_subject_teacher_assignment(uuid, uuid, uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Fix respond_to_teaching_request notification INSERT
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.respond_to_teaching_request(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_decision text,
    p_note text DEFAULT NULL
)
RETURNS public.subject_teacher_assignment_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id         uuid;
    v_caller_name       text;
    v_caller_status     text;
    v_classroom_name    text;
    v_classroom_college text;
    v_subject_code      text;
    v_subject_name      text;
    v_request           public.subject_teacher_assignment_requests;
    v_result            public.subject_teacher_assignment_requests;
BEGIN
    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_decision NOT IN ('accepted', 'rejected') THEN
        RAISE EXCEPTION 'Invalid decision "%". Must be accepted or rejected.', p_decision;
    END IF;

    SELECT display_name, status INTO v_caller_name, v_caller_status
    FROM public.profiles
    WHERE id = v_caller_id;

    IF v_caller_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Only active faculty accounts can respond to teaching requests.';
    END IF;

    -- Lock classroom first to serialize concurrent accept/reassign/cancel operations
    SELECT name, college_id INTO v_classroom_name, v_classroom_college
    FROM public.classrooms
    WHERE id = p_classroom_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Classroom with ID % not found.', p_classroom_id;
    END IF;

    SELECT * INTO v_request
    FROM public.subject_teacher_assignment_requests
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id = v_caller_id
      AND status = 'pending'
    ORDER BY requested_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No pending teaching request found for this classroom and subject.';
    END IF;

    SELECT code, name INTO v_subject_code, v_subject_name
    FROM public.subjects
    WHERE id = p_subject_id;

    IF p_decision = 'accepted' THEN
        -- Atomically replace any previous accepted teacher for (classroom_id, subject_id)
        DELETE FROM public.subject_teacher_assignments
        WHERE classroom_id = p_classroom_id
          AND subject_id = p_subject_id
          AND teacher_id <> v_caller_id;

        INSERT INTO public.subject_teacher_assignments (
            classroom_id,
            subject_id,
            teacher_id,
            assigned_at
        ) VALUES (
            p_classroom_id,
            p_subject_id,
            v_caller_id,
            now()
        )
        ON CONFLICT (classroom_id, subject_id, teacher_id) DO UPDATE
            SET assigned_at = EXCLUDED.assigned_at;

        -- Mark superseded pending/accepted requests for other teachers as cancelled
        UPDATE public.subject_teacher_assignment_requests
        SET status = 'cancelled',
            updated_at = now()
        WHERE classroom_id = p_classroom_id
          AND subject_id = p_subject_id
          AND teacher_id <> v_caller_id
          AND status IN ('pending', 'accepted');
    END IF;

    UPDATE public.subject_teacher_assignment_requests
    SET status = p_decision,
        responded_at = now(),
        response_note = NULLIF(trim(COALESCE(p_note, '')), ''),
        updated_at = now()
    WHERE id = v_request.id
    RETURNING * INTO v_result;

    IF v_request.requested_by IS NOT NULL AND v_request.requested_by <> v_caller_id THEN
        PERFORM set_config('academio.teaching_request_rpc', 'true', true);
        INSERT INTO public.notifications (
            recipient_id,
            title,
            message,
            type,
            severity,
            related_record_type,
            related_record_id,
            classroom_id,
            subject_id,
            college_id
        ) VALUES (
            v_request.requested_by,
            CASE WHEN p_decision = 'accepted' THEN 'Teaching Request Accepted' ELSE 'Teaching Request Rejected' END,
            format(
                '%s %s teaching %s (%s) for %s.%s',
                COALESCE(v_caller_name, 'Faculty'),
                p_decision,
                COALESCE(v_subject_name, 'Subject'),
                COALESCE(v_subject_code, ''),
                COALESCE(v_classroom_name, 'Classroom'),
                CASE WHEN p_note IS NOT NULL AND trim(p_note) <> ''
                     THEN format(' Reason: %s', trim(p_note))
                     ELSE ''
                END
            ),
            'system',
            CASE WHEN p_decision = 'accepted' THEN 'normal' ELSE 'high' END,
            'subject',
            v_result.id,
            p_classroom_id,
            p_subject_id,
            COALESCE(v_classroom_college, 'all')
        );
        PERFORM set_config('academio.teaching_request_rpc', '', true);
    END IF;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_teaching_request(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_teaching_request(uuid, uuid, text, text) TO authenticated;

COMMIT;
