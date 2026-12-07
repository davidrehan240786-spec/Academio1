-- ============================================================================
-- Migration 041: Enforce True 1:1 Subject-to-Teacher Allotment
--
-- Goals:
--   1. Enforce at most one accepted teacher per (classroom_id, subject_id)
--      via a unique index on public.subject_teacher_assignments.
--   2. Enforce at most one pending teaching request per (classroom_id, subject_id)
--      via a partial unique index on public.subject_teacher_assignment_requests.
--   3. Make request, accept/reject, cancel, and admin remove RPCs atomic by
--      locking the target classroom row FOR UPDATE so concurrent reassignments
--      cannot create duplicate accepted or pending rows.
--   4. Safely guard against pre-existing duplicates without blind deletion.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Safe Pre-Flight Duplicate Audit Guard (Non-Destructive)
--    If duplicate accepted allocations or duplicate pending requests exist,
--    abort with a clear message so an operator can review and clean them
--    explicitly before applying the unique indexes.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_dup_accepted integer;
    v_dup_pending  integer;
BEGIN
    SELECT COUNT(*) INTO v_dup_accepted
    FROM (
        SELECT classroom_id, subject_id
        FROM public.subject_teacher_assignments
        GROUP BY classroom_id, subject_id
        HAVING COUNT(*) > 1
    ) d;

    IF v_dup_accepted > 0 THEN
        RAISE EXCEPTION
            'Cannot enforce 1:1 unique index: % (classroom_id, subject_id) pair(s) in public.subject_teacher_assignments have multiple teachers. Run the pre-flight audit and cleanup query first.',
            v_dup_accepted;
    END IF;

    SELECT COUNT(*) INTO v_dup_pending
    FROM (
        SELECT classroom_id, subject_id
        FROM public.subject_teacher_assignment_requests
        WHERE status = 'pending'
        GROUP BY classroom_id, subject_id
        HAVING COUNT(*) > 1
    ) p;

    IF v_dup_pending > 0 THEN
        RAISE EXCEPTION
            'Cannot enforce single-pending unique index: % (classroom_id, subject_id) pair(s) in public.subject_teacher_assignment_requests have multiple pending requests. Resolve or cancel stale pending requests first.',
            v_dup_pending;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Unique Indexes for 1:1 Active Allocation & Single Pending Request
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uidx_subject_teacher_assignments_classroom_subject
    ON public.subject_teacher_assignments (classroom_id, subject_id);

CREATE UNIQUE INDEX IF NOT EXISTS uidx_subject_teacher_assignment_requests_pending
    ON public.subject_teacher_assignment_requests (classroom_id, subject_id)
    WHERE status = 'pending';

-- ----------------------------------------------------------------------------
-- 3. Atomic RPC: request_subject_teacher_assignment
--    Serializes on classroom row FOR UPDATE, cancels any competing pending
--    requests for (classroom_id, subject_id), and preserves rejected/cancelled
--    history.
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

    INSERT INTO public.notifications (
        user_id, college_id, type, title, message, link_target, related_record_id, related_record_type
    ) VALUES (
        p_teacher_id,
        COALESCE(v_classroom_college, 'col-1'),
        'teaching_request',
        'New Subject Teaching Request',
        format(
            '%s requested you to teach %s (%s) for %s. Please accept or reject in your dashboard.',
            COALESCE(v_caller_name, 'Academic Coordinator'),
            COALESCE(v_subject_name, 'Subject'),
            COALESCE(v_subject_code, ''),
            COALESCE(v_classroom_name, 'Classroom')
        ),
        'dashboard',
        v_result.id,
        'teaching_request'
    );

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.request_subject_teacher_assignment(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_subject_teacher_assignment(uuid, uuid, uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Atomic RPC: respond_to_teaching_request
--    Locks classroom row FOR UPDATE before replacing any previous accepted
--    allocation and cancelling superseded accepted/pending request rows.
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

    IF v_request.requested_by IS NOT NULL THEN
        INSERT INTO public.notifications (
            user_id, college_id, type, title, message, link_target, related_record_id, related_record_type
        ) VALUES (
            v_request.requested_by,
            COALESCE(v_classroom_college, 'col-1'),
            'teaching_request_response',
            CASE WHEN p_decision = 'accepted' THEN 'Teaching Request Accepted' ELSE 'Teaching Request Rejected' END,
            format(
                '%s %s teaching %s (%s) for %s.',
                COALESCE(v_caller_name, 'Faculty'),
                p_decision,
                COALESCE(v_subject_name, 'Subject'),
                COALESCE(v_subject_code, ''),
                COALESCE(v_classroom_name, 'Classroom')
            ),
            'teacher-management',
            v_result.id,
            'teaching_request'
        );
    END IF;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_teaching_request(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_teaching_request(uuid, uuid, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Atomic RPC: cancel_teaching_request & admin_remove_subject_teacher
--    Ensure both tables stay synchronized under classroom row lock.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_teaching_request(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_teacher_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_role       text;
    v_classroom_college text;
BEGIN
    v_caller_role := COALESCE(public.current_app_role(), '');

    IF v_caller_role <> 'admin' AND NOT public.is_class_teacher_of(p_classroom_id) THEN
        RAISE EXCEPTION 'Access denied. Only administrators or the assigned class teacher can cancel subject allotments.';
    END IF;

    SELECT college_id INTO v_classroom_college
    FROM public.classrooms
    WHERE id = p_classroom_id
    FOR UPDATE;

    IF FOUND AND NOT public.is_authorized_for_college(v_classroom_college) THEN
        RAISE EXCEPTION 'Access denied. Target classroom belongs to another college tenant.';
    END IF;

    UPDATE public.subject_teacher_assignment_requests
    SET status = 'cancelled',
        updated_at = now()
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id = p_teacher_id
      AND status IN ('pending', 'accepted');

    DELETE FROM public.subject_teacher_assignments
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id = p_teacher_id;

    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_teaching_request(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_teaching_request(uuid, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_remove_subject_teacher(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_teacher_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_classroom_college text;
BEGIN
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can remove subject teacher assignments.';
    END IF;

    SELECT college_id INTO v_classroom_college
    FROM public.classrooms
    WHERE id = p_classroom_id
    FOR UPDATE;

    IF FOUND AND NOT public.is_authorized_for_college(v_classroom_college) THEN
        RAISE EXCEPTION 'Access denied. Target classroom belongs to another college tenant.';
    END IF;

    UPDATE public.subject_teacher_assignment_requests
    SET status = 'cancelled',
        updated_at = now()
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id = p_teacher_id
      AND status IN ('pending', 'accepted');

    DELETE FROM public.subject_teacher_assignments
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id = p_teacher_id;

    RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_remove_subject_teacher(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_remove_subject_teacher(uuid, uuid, uuid) TO authenticated;

COMMIT;
