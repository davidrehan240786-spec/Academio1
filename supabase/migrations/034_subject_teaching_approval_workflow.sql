-- ============================================================================
-- Migration 034: Unified College ERP Teaching Assignment Workflow (Two-Table)
--
-- Single source of truth:
--   1. public.subject_teacher_assignment_requests
--      Tracks Pending / Accepted / Rejected / Cancelled teaching request history.
--   2. public.subject_teacher_assignments
--      Stores ONLY accepted, active teaching allocations (grants classroom,
--      attendance, IA, assignments, and student access).
--
-- Timetable periods reference classroom + subject + teacher, but NEVER
-- independently grant teaching access.
-- ============================================================================

BEGIN;

-- =========================================================================
-- 1. Create public.subject_teacher_assignment_requests
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.subject_teacher_assignment_requests (
    id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id     uuid        NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id       uuid        NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    teacher_id       uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status           text        NOT NULL DEFAULT 'pending'
                                 CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
    requested_by     uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
    requested_at     timestamptz NOT NULL DEFAULT now(),
    responded_at     timestamptz,
    response_note    text,
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_star_classroom_subject
    ON public.subject_teacher_assignment_requests(classroom_id, subject_id);

CREATE INDEX IF NOT EXISTS idx_star_teacher_status
    ON public.subject_teacher_assignment_requests(teacher_id, status);

CREATE INDEX IF NOT EXISTS idx_star_classroom_subject_status
    ON public.subject_teacher_assignment_requests(classroom_id, subject_id, status);

-- =========================================================================
-- 2. Keep public.subject_teacher_assignments clean (accepted allocations only)
-- =========================================================================
-- Recreate enrolled student read policy without status column dependency first
DROP POLICY IF EXISTS "subject_teacher_assignments_enrolled_student_read" ON public.subject_teacher_assignments;
CREATE POLICY "subject_teacher_assignments_enrolled_student_read"
    ON public.subject_teacher_assignments
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'student'
        AND public.is_student_enrolled(classroom_id, (SELECT auth.uid()))
        AND EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            JOIN public.subjects AS s ON s.id = subject_id
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
              AND (s.college_id IS NULL OR s.college_id = c.college_id)
        )
    );

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'subject_teacher_assignments'
          AND column_name = 'status'
    ) THEN
        -- Preserve any prior request rows in the new requests table and keep only accepted allocations
        EXECUTE $mig$
            INSERT INTO public.subject_teacher_assignment_requests (
                classroom_id, subject_id, teacher_id, status, requested_by, requested_at, responded_at, response_note, updated_at
            )
            SELECT
                classroom_id,
                subject_id,
                teacher_id,
                status,
                requested_by,
                COALESCE(requested_at, assigned_at, now()),
                responded_at,
                response_note,
                COALESCE(updated_at, now())
            FROM public.subject_teacher_assignments
            WHERE NOT EXISTS (
                SELECT 1
                FROM public.subject_teacher_assignment_requests r
                WHERE r.classroom_id = subject_teacher_assignments.classroom_id
                  AND r.subject_id = subject_teacher_assignments.subject_id
                  AND r.teacher_id = subject_teacher_assignments.teacher_id
                  AND r.status = subject_teacher_assignments.status
            );
            DELETE FROM public.subject_teacher_assignments WHERE status <> 'accepted';
        $mig$;

        ALTER TABLE public.subject_teacher_assignments
            DROP CONSTRAINT IF EXISTS subject_teacher_assignments_status_check;
        ALTER TABLE public.subject_teacher_assignments
            DROP COLUMN status CASCADE;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'subject_teacher_assignments'
          AND column_name = 'requested_by'
    ) THEN
        ALTER TABLE public.subject_teacher_assignments DROP COLUMN requested_by;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'subject_teacher_assignments'
          AND column_name = 'requested_at'
    ) THEN
        ALTER TABLE public.subject_teacher_assignments DROP COLUMN requested_at;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'subject_teacher_assignments'
          AND column_name = 'responded_at'
    ) THEN
        ALTER TABLE public.subject_teacher_assignments DROP COLUMN responded_at;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'subject_teacher_assignments'
          AND column_name = 'response_note'
    ) THEN
        ALTER TABLE public.subject_teacher_assignments DROP COLUMN response_note;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'subject_teacher_assignments'
          AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE public.subject_teacher_assignments DROP COLUMN updated_at;
    END IF;

    DROP INDEX IF EXISTS public.idx_sta_teacher_status;
    DROP INDEX IF EXISTS public.idx_sta_classroom_subject_status;
END $$;

-- =========================================================================
-- 3. Enable RLS & define policies on subject_teacher_assignment_requests
-- =========================================================================
ALTER TABLE public.subject_teacher_assignment_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS star_admin_all ON public.subject_teacher_assignment_requests;
CREATE POLICY star_admin_all
    ON public.subject_teacher_assignment_requests
    FOR ALL
    TO authenticated
    USING (
        public.current_app_role() = 'admin'
        AND EXISTS (
            SELECT 1 FROM public.classrooms c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    )
    WITH CHECK (
        public.current_app_role() = 'admin'
        AND EXISTS (
            SELECT 1 FROM public.classrooms c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

DROP POLICY IF EXISTS star_class_teacher_select ON public.subject_teacher_assignment_requests;
CREATE POLICY star_class_teacher_select
    ON public.subject_teacher_assignment_requests
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'class_teacher'
        AND public.is_class_teacher_of(classroom_id)
    );

DROP POLICY IF EXISTS star_class_teacher_insert ON public.subject_teacher_assignment_requests;
CREATE POLICY star_class_teacher_insert
    ON public.subject_teacher_assignment_requests
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() = 'class_teacher'
        AND public.is_class_teacher_of(classroom_id)
    );

DROP POLICY IF EXISTS star_teacher_select ON public.subject_teacher_assignment_requests;
CREATE POLICY star_teacher_select
    ON public.subject_teacher_assignment_requests
    FOR SELECT
    TO authenticated
    USING (
        teacher_id = (SELECT auth.uid())
    );

-- =========================================================================
-- 4. Authorization helpers rely strictly on subject_teacher_assignments
--    (which contains ONLY accepted allocations)
-- =========================================================================
CREATE OR REPLACE FUNCTION public.is_subject_teacher_of(
    p_classroom_id uuid,
    p_subject_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.subject_teacher_assignments AS a
        JOIN public.profiles AS p ON p.id = a.teacher_id
        WHERE a.classroom_id = p_classroom_id
          AND a.subject_id = p_subject_id
          AND a.teacher_id = (SELECT auth.uid())
          AND p.status = 'active'
          AND p.must_change_password = false
    );
$$;

REVOKE ALL ON FUNCTION public.is_subject_teacher_of(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_subject_teacher_of(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_subject_teacher_in_classroom(
    p_classroom_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.subject_teacher_assignments AS a
        JOIN public.profiles AS p ON p.id = a.teacher_id
        WHERE a.classroom_id = p_classroom_id
          AND a.teacher_id = (SELECT auth.uid())
          AND p.status = 'active'
          AND p.must_change_password = false
    );
$$;

REVOKE ALL ON FUNCTION public.is_subject_teacher_in_classroom(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_subject_teacher_in_classroom(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_manage_subject(p_subject_id uuid, p_college_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        public.is_authorized_for_college(p_college_id)
        AND (
            public.current_app_role() = 'admin'
            OR (
                public.current_app_role() = 'class_teacher'
                AND (
                    EXISTS (
                        SELECT 1
                        FROM public.subject_teacher_assignments sta
                        JOIN public.class_teacher_assignments cta
                          ON cta.classroom_id = sta.classroom_id
                        WHERE sta.subject_id = p_subject_id
                          AND cta.teacher_id = (SELECT auth.uid())
                    )
                    OR EXISTS (
                        SELECT 1
                        FROM public.subject_teacher_assignments sta
                        WHERE sta.subject_id = p_subject_id
                          AND sta.teacher_id = (SELECT auth.uid())
                    )
                )
            )
            OR (
                public.current_app_role() = 'subject_teacher'
                AND EXISTS (
                    SELECT 1
                    FROM public.subject_teacher_assignments sta
                    WHERE sta.subject_id = p_subject_id
                      AND sta.teacher_id = (SELECT auth.uid())
                )
            )
        );
$$;

REVOKE ALL ON FUNCTION public.can_manage_subject(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_subject(uuid, text) TO authenticated;

-- =========================================================================
-- 5. Notifications trigger: allow controlled bypass for teaching_request_rpc
-- =========================================================================
CREATE OR REPLACE FUNCTION public.notifications_validate_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id         uuid;
    v_caller_role       text;
    v_caller_college    text;
    v_caller_status     text;
    v_recipient_role    text;
    v_recipient_college text;
    v_recipient_status  text;
BEGIN
    IF current_setting('academio.teaching_request_rpc', true) = 'true' THEN
        RETURN NEW;
    END IF;

    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Unauthenticated notification dispatch is not permitted';
    END IF;

    SELECT role, college, status
    INTO v_caller_role, v_caller_college, v_caller_status
    FROM public.profiles
    WHERE id = v_caller_id;

    SELECT role, college, status
    INTO v_recipient_role, v_recipient_college, v_recipient_status
    FROM public.profiles
    WHERE id = NEW.recipient_id;

    IF v_caller_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Inactive or suspended accounts cannot dispatch notifications';
    END IF;

    IF v_caller_role = 'subject_teacher' THEN
        IF v_recipient_role NOT IN ('student', 'class_teacher') THEN
            RAISE EXCEPTION 'Subject teachers may only notify students and class teachers';
        END IF;
        IF v_recipient_status <> 'active' THEN
            RAISE EXCEPTION 'Cannot dispatch notification to an inactive or suspended student';
        END IF;
        IF NOT public.is_student_enrolled(NEW.classroom_id, NEW.recipient_id) THEN
            RAISE EXCEPTION 'Recipient is not an active enrolled student in this classroom';
        END IF;
        IF v_caller_college IS NULL OR trim(v_caller_college) = '' OR v_recipient_college IS NULL OR trim(v_recipient_college) = '' OR v_recipient_college <> v_caller_college THEN
            RAISE EXCEPTION 'College tenant mismatch for notification dispatch';
        END IF;
        NEW.college_id := v_caller_college;

    ELSIF v_caller_role = 'student' THEN
        RAISE EXCEPTION 'Students are not permitted to dispatch notifications';

    ELSIF v_caller_role = 'admin' THEN
        IF v_caller_college IS NOT NULL AND trim(v_caller_college) <> '' AND v_caller_college <> 'all' THEN
            IF v_recipient_college IS NULL OR v_recipient_college <> v_caller_college THEN
                RAISE EXCEPTION 'Admins cannot dispatch notifications outside their college';
            END IF;
            NEW.college_id := v_caller_college;
        ELSE
            NEW.college_id := COALESCE(NULLIF(trim(NEW.college_id), ''), v_recipient_college, 'all');
        END IF;
    END IF;

    IF NEW.is_read = true THEN
        NEW.read_at := COALESCE(NEW.read_at, now());
    ELSE
        NEW.read_at := NULL;
    END IF;

    RETURN NEW;
END;
$$;

-- =========================================================================
-- 6. RPC: request_subject_teacher_assignment()
--    Creates a 'pending' row in subject_teacher_assignment_requests.
--    Reuses existing pending request or active allocation without duplicates.
-- =========================================================================
DROP FUNCTION IF EXISTS public.request_subject_teacher_assignment(uuid, uuid, uuid);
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

    -- Cancel any OTHER pending requests for this classroom + subject (reassignment)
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

    -- Insert new pending request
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

    -- Notify target teacher
    PERFORM set_config('academio.teaching_request_rpc', 'true', true);
    INSERT INTO public.notifications (
        recipient_id,
        title,
        message,
        type,
        severity,
        related_record_type,
        classroom_id,
        subject_id,
        college_id
    ) VALUES (
        p_teacher_id,
        'New Teaching Assignment Request',
        format('%s requested you to teach %s (%s) for %s. Accept or reject in Teaching Requests.',
            COALESCE(v_caller_name, 'Academic Coordinator'),
            v_subject_code,
            v_subject_name,
            v_classroom_name
        ),
        'system',
        'normal',
        'subject',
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

-- =========================================================================
-- 7. RPC: respond_to_teaching_request()
--    Teacher accepts or rejects.
--    On accept: inserts active allocation into subject_teacher_assignments.
--    On reject: updates request status only; notifies requester.
-- =========================================================================
DROP FUNCTION IF EXISTS public.respond_to_teaching_request(uuid, uuid, text, text);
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

    SELECT name, college_id INTO v_classroom_name, v_classroom_college
    FROM public.classrooms
    WHERE id = p_classroom_id;

    SELECT code, name INTO v_subject_code, v_subject_name
    FROM public.subjects
    WHERE id = p_subject_id;

    IF p_decision = 'accepted' THEN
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

        UPDATE public.subject_teacher_assignment_requests
        SET status = 'cancelled',
            updated_at = now()
        WHERE classroom_id = p_classroom_id
          AND subject_id = p_subject_id
          AND teacher_id <> v_caller_id
          AND status = 'pending';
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
            classroom_id,
            subject_id,
            college_id
        ) VALUES (
            v_request.requested_by,
            CASE WHEN p_decision = 'accepted' THEN 'Teaching Request Accepted' ELSE 'Teaching Request Rejected' END,
            format('%s %s the request to teach %s (%s) for %s.%s',
                COALESCE(v_caller_name, 'Faculty'),
                CASE WHEN p_decision = 'accepted' THEN 'accepted' ELSE 'rejected' END,
                v_subject_code,
                v_subject_name,
                v_classroom_name,
                CASE WHEN p_note IS NOT NULL AND trim(p_note) <> ''
                     THEN format(' Reason: %s', trim(p_note))
                     ELSE ''
                END
            ),
            'system',
            CASE WHEN p_decision = 'accepted' THEN 'normal' ELSE 'high' END,
            'subject',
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

-- =========================================================================
-- 8. RPC: cancel_teaching_request()
--    Cancels pending/accepted request and removes active allocation if any.
-- =========================================================================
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
    v_caller_role text;
BEGIN
    v_caller_role := COALESCE(public.current_app_role(), '');

    IF v_caller_role <> 'admin' AND NOT public.is_class_teacher_of(p_classroom_id) THEN
        RAISE EXCEPTION 'Access denied. Only administrators or the assigned class teacher can cancel subject allotments.';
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

-- =========================================================================
-- 9. RPC: admin_assign_subject_teacher()
--    Legacy compatibility: routes through request_subject_teacher_assignment
--    so timetable/admin selection never silently bypasses teacher approval.
-- =========================================================================
DROP FUNCTION IF EXISTS public.admin_assign_subject_teacher(uuid, uuid, uuid);
CREATE OR REPLACE FUNCTION public.admin_assign_subject_teacher(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_teacher_id uuid
)
RETURNS public.subject_teacher_assignment_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    RETURN public.request_subject_teacher_assignment(p_classroom_id, p_subject_id, p_teacher_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_subject_teacher(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_assign_subject_teacher(uuid, uuid, uuid) TO authenticated;

-- =========================================================================
-- 10. Grant table permissions
-- =========================================================================
GRANT SELECT, INSERT, UPDATE ON public.subject_teacher_assignment_requests TO authenticated;

COMMIT;
