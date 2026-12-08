-- ============================================================================
-- Academio Database Migration
-- Version: 049
-- Description: Fix Class Teacher student join-request hydration & approval:
--              1. Stop hardcoding 'RV College of Engineering' on public signup
--                 in handle_new_auth_user() when no college metadata is sent.
--              2. Update can_view_profile() clause 5 so active Class Teachers
--                 can view profiles of active students with pending join
--                 requests in their assigned classroom even when the student's
--                 college is unbound/legacy signup default.
--              3. Add scoped SECURITY DEFINER RPC list_classroom_join_requests()
--                 returning student name, email (from auth.users), USN, phone,
--                 department, semester, section, and classroom name strictly
--                 within existing admin/class_teacher/student boundaries.
--              4. Fix respond_to_join_request() to bind unbound/legacy-default
--                 student profiles to the approved classroom's college_id,
--                 insert student_enrollments, and atomically dispatch a
--                 valid public.notifications row (recipient_id, join_request).
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Update handle_new_auth_user() to avoid hardcoding an unrelated college
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_raw_usn text;
    v_clean_usn text;
    v_raw_sem text;
    v_sem_int integer;
    v_raw_phone text;
    v_clean_phone text;
    v_raw_dept text;
    v_clean_dept text;
    v_raw_sec text;
    v_clean_sec text;
    v_raw_college text;
    v_clean_college text;
    v_raw_name text;
    v_clean_name text;
    v_assigned_role text;
BEGIN
    -- Determine role: strictly enforce 'student' unless server-side app_metadata sets 'admin'
    IF (NEW.raw_app_meta_data ->> 'role') = 'admin' THEN
        v_assigned_role := 'admin';
    ELSE
        v_assigned_role := 'student';
    END IF;

    -- Extract and sanitize display name
    v_raw_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
        'Academio User'
    );
    v_clean_name := substring(v_raw_name from 1 for 100);

    -- Extract self-reported metadata fields
    v_raw_usn := NULLIF(trim(NEW.raw_user_meta_data ->> 'usn'), '');
    v_raw_sem := NULLIF(trim(NEW.raw_user_meta_data ->> 'semester'), '');
    v_raw_phone := NULLIF(trim(NEW.raw_user_meta_data ->> 'phone'), '');
    v_raw_dept := NULLIF(trim(NEW.raw_user_meta_data ->> 'department'), '');
    v_raw_sec := NULLIF(trim(NEW.raw_user_meta_data ->> 'section'), '');
    v_raw_college := NULLIF(trim(NEW.raw_user_meta_data ->> 'college'), '');

    -- Sanitize USN
    IF v_raw_usn IS NOT NULL THEN
        v_clean_usn := upper(v_raw_usn);
        IF length(v_clean_usn) BETWEEN 3 AND 25 AND v_clean_usn ~ '^[0-9A-Z]{3,25}$' THEN
            IF EXISTS (
                SELECT 1 FROM public.profiles
                WHERE usn IS NOT NULL AND upper(trim(usn)) = v_clean_usn
            ) THEN
                v_clean_usn := NULL;
            END IF;
        ELSE
            v_clean_usn := NULL;
        END IF;
    ELSE
        v_clean_usn := NULL;
    END IF;

    -- Sanitize Semester
    IF v_raw_sem IS NOT NULL THEN
        BEGIN
            v_sem_int := v_raw_sem::integer;
            IF v_sem_int < 1 OR v_sem_int > 10 THEN
                v_sem_int := NULL;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            v_sem_int := NULL;
        END;
    ELSE
        v_sem_int := NULL;
    END IF;

    -- Sanitize Phone
    IF v_raw_phone IS NOT NULL AND length(v_raw_phone) BETWEEN 7 AND 20 THEN
        v_clean_phone := v_raw_phone;
    ELSE
        v_clean_phone := NULL;
    END IF;

    -- Sanitize Department
    IF v_raw_dept IS NOT NULL AND length(v_raw_dept) <= 100 THEN
        v_clean_dept := v_raw_dept;
    ELSE
        v_clean_dept := NULL;
    END IF;

    -- Sanitize Section
    IF v_raw_sec IS NOT NULL AND length(v_raw_sec) <= 10 THEN
        v_clean_sec := upper(v_raw_sec);
    ELSE
        v_clean_sec := NULL;
    END IF;

    -- Sanitize College: keep NULL when omitted on public signup; bound on classroom approval
    IF v_raw_college IS NOT NULL AND length(v_raw_college) <= 150 THEN
        v_clean_college := v_raw_college;
    ELSE
        v_clean_college := NULL;
    END IF;

    INSERT INTO public.profiles (
        id,
        display_name,
        role,
        usn,
        phone,
        college,
        department,
        semester,
        section,
        status,
        created_at,
        updated_at
    ) VALUES (
        NEW.id,
        v_clean_name,
        v_assigned_role,
        v_clean_usn,
        v_clean_phone,
        v_clean_college,
        v_clean_dept,
        v_sem_int,
        v_clean_sec,
        'active',
        now(),
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        role = CASE
            WHEN (NEW.raw_app_meta_data ->> 'role') = 'admin' THEN 'admin'
            ELSE public.profiles.role
        END,
        status = 'active',
        college = COALESCE(public.profiles.college, EXCLUDED.college),
        updated_at = now();

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 2. Update can_view_profile() so Class Teachers see pending join-request
--    student profiles even when college is unbound or legacy signup default
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_view_profile(p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        -- 1. Self-inspection preserved
        p_profile_id = (SELECT auth.uid())

        -- 2. Active Admins can view profiles within their own college (or super-admin for all)
        OR (
            public.current_app_role() = 'admin'
            AND EXISTS (
                SELECT 1
                FROM public.profiles AS caller
                JOIN public.profiles AS target ON target.id = p_profile_id
                WHERE caller.id = (SELECT auth.uid())
                  AND caller.status = 'active'
                  AND (
                      caller.college IS NULL
                      OR caller.college = 'all'
                      OR caller.college = target.college
                      OR target.college IS NULL
                  )
            )
        )

        -- 3. Active Class Teachers can view active students enrolled in their assigned classrooms
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.classrooms AS c
              ON c.id = e.classroom_id
            JOIN public.class_teacher_assignments AS cta
              ON cta.classroom_id = e.classroom_id
            JOIN public.profiles AS tp
              ON tp.id = cta.teacher_id
            JOIN public.profiles AS sp
              ON sp.id = e.student_id
            WHERE e.student_id = p_profile_id
              AND cta.teacher_id = (SELECT auth.uid())
              AND tp.status = 'active'
              AND sp.status = 'active'
              AND (tp.college IS NULL OR tp.college = c.college_id)
              AND (sp.college IS NULL OR sp.college = c.college_id)
        )

        -- 4. Active Subject Teachers can view active students in classrooms they teach
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.classrooms AS c
              ON c.id = e.classroom_id
            JOIN public.subject_teacher_assignments AS sta
              ON sta.classroom_id = e.classroom_id
            JOIN public.profiles AS tp
              ON tp.id = sta.teacher_id
            JOIN public.profiles AS sp
              ON sp.id = e.student_id
            WHERE e.student_id = p_profile_id
              AND sta.teacher_id = (SELECT auth.uid())
              AND tp.status = 'active'
              AND sp.status = 'active'
              AND (tp.college IS NULL OR tp.college = c.college_id)
              AND (sp.college IS NULL OR sp.college = c.college_id)
        )

        -- 5. Active Class Teachers can view active students with join requests in assigned classrooms
        OR EXISTS (
            SELECT 1
            FROM public.join_requests AS jr
            JOIN public.classrooms AS c
              ON c.id = jr.classroom_id
            JOIN public.class_teacher_assignments AS cta
              ON cta.classroom_id = jr.classroom_id
            JOIN public.profiles AS tp
              ON tp.id = cta.teacher_id
            JOIN public.profiles AS sp
              ON sp.id = jr.student_id
            WHERE jr.student_id = p_profile_id
              AND cta.teacher_id = (SELECT auth.uid())
              AND tp.status = 'active'
              AND sp.status = 'active'
              AND (tp.college IS NULL OR tp.college = c.college_id)
              AND (
                  sp.college IS NULL
                  OR trim(sp.college) = ''
                  OR sp.college IN ('col-1', 'RV College of Engineering')
                  OR sp.college = c.college_id
              )
        )

        -- 6. Active faculty and Admin discovery within the same college
        OR (
            public.current_app_role() IN ('admin', 'class_teacher', 'subject_teacher')
            AND EXISTS (
                SELECT 1
                FROM public.profiles AS caller
                JOIN public.profiles AS target ON target.id = p_profile_id
                WHERE caller.id = (SELECT auth.uid())
                  AND caller.status = 'active'
                  AND target.role IN ('admin', 'class_teacher', 'subject_teacher')
                  AND (
                      target.status = 'active'
                      OR public.current_app_role() = 'class_teacher'
                  )
                  AND (
                      caller.college IS NULL
                      OR caller.college = 'all'
                      OR target.college IS NULL
                      OR caller.college = target.college
                  )
            )
        );
$$;

REVOKE ALL ON FUNCTION public.can_view_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Scoped RPC: list_classroom_join_requests()
--    Hydrates join requests with student profile & auth email strictly for
--    authorized Admin, assigned Class Teacher, or the requesting Student.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_classroom_join_requests(
    p_classroom_id uuid DEFAULT NULL
)
RETURNS TABLE (
    id uuid,
    classroom_id uuid,
    classroom_name text,
    student_id uuid,
    student_name text,
    student_email text,
    student_usn text,
    student_phone text,
    student_department text,
    student_semester integer,
    student_section text,
    status text,
    requested_at timestamptz,
    responded_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        jr.id,
        jr.classroom_id,
        c.name AS classroom_name,
        jr.student_id,
        sp.display_name AS student_name,
        COALESCE(u.email, '')::text AS student_email,
        COALESCE(sp.usn, '')::text AS student_usn,
        COALESCE(sp.phone, '')::text AS student_phone,
        sp.department AS student_department,
        sp.semester AS student_semester,
        sp.section AS student_section,
        jr.status,
        jr.requested_at,
        jr.responded_at
    FROM public.join_requests AS jr
    JOIN public.classrooms AS c
      ON c.id = jr.classroom_id
    LEFT JOIN public.profiles AS sp
      ON sp.id = jr.student_id
    LEFT JOIN auth.users AS u
      ON u.id = jr.student_id
    WHERE (p_classroom_id IS NULL OR jr.classroom_id = p_classroom_id)
      AND (
          (
              public.current_app_role() = 'admin'
              AND public.is_authorized_for_college(c.college_id)
          )
          OR (
              public.current_app_role() = 'class_teacher'
              AND public.is_class_teacher_of(jr.classroom_id)
              AND public.is_authorized_for_college(c.college_id)
          )
          OR (
              public.current_app_role() = 'student'
              AND jr.student_id = (SELECT auth.uid())
          )
      )
    ORDER BY jr.requested_at DESC;
$$;

REVOKE ALL ON FUNCTION public.list_classroom_join_requests(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_classroom_join_requests(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Fix respond_to_join_request():
--    - Align unbound / legacy-default student college on approval
--    - Atomically update join_requests, insert student_enrollments, and
--      dispatch notification using actual public.notifications schema
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.respond_to_join_request(
    p_request_id uuid,
    p_decision text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_request   public.join_requests%ROWTYPE;
    v_classroom public.classrooms%ROWTYPE;
    v_student   public.profiles%ROWTYPE;
    v_is_unbound_college boolean;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF COALESCE(public.current_app_role(), '') <> 'class_teacher' THEN
        RAISE EXCEPTION 'Only active Class Teachers can respond to join requests';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected';
    END IF;

    SELECT *
      INTO v_request
    FROM public.join_requests AS jr
    WHERE jr.id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Join request not found';
    END IF;

    SELECT *
      INTO v_classroom
    FROM public.classrooms AS c
    WHERE c.id = v_request.classroom_id;

    IF NOT FOUND OR v_classroom.status <> 'active' THEN
        RAISE EXCEPTION 'Target classroom is not active';
    END IF;

    IF NOT public.is_authorized_for_college(v_classroom.college_id) THEN
        RAISE EXCEPTION 'Access denied. Classroom belongs to another college tenant';
    END IF;

    IF NOT public.is_class_teacher_of(v_request.classroom_id) THEN
        RAISE EXCEPTION 'You are not assigned to this classroom';
    END IF;

    IF v_request.status <> 'pending' THEN
        RAISE EXCEPTION 'This request has already been processed';
    END IF;

    IF p_decision = 'approved' THEN
        SELECT *
          INTO v_student
        FROM public.profiles AS p
        WHERE p.id = v_request.student_id
        FOR UPDATE;

        IF NOT FOUND OR v_student.role <> 'student' OR v_student.status <> 'active' THEN
            RAISE EXCEPTION 'Only active student accounts can be enrolled via join requests';
        END IF;

        v_is_unbound_college := (
            v_student.college IS NULL
            OR trim(v_student.college) = ''
            OR v_student.college IN ('col-1', 'RV College of Engineering')
        );

        IF NOT v_is_unbound_college AND v_student.college IS DISTINCT FROM v_classroom.college_id THEN
            RAISE EXCEPTION 'Access denied. Student belongs to a different college tenant';
        END IF;

        IF v_is_unbound_college AND v_classroom.college_id IS NOT NULL THEN
            UPDATE public.profiles
               SET college = v_classroom.college_id,
                   updated_at = now()
             WHERE id = v_student.id;
        END IF;
    END IF;

    UPDATE public.join_requests
       SET status = p_decision,
           responded_at = now()
     WHERE id = p_request_id;

    IF p_decision = 'approved' THEN
        INSERT INTO public.student_enrollments (classroom_id, student_id)
        VALUES (v_request.classroom_id, v_request.student_id)
        ON CONFLICT (classroom_id, student_id) DO NOTHING;
    END IF;

    -- Atomically notify student using actual public.notifications schema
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
        college_id
    ) VALUES (
        v_request.student_id,
        CASE WHEN p_decision = 'approved' THEN 'Classroom Join Request Approved' ELSE 'Classroom Join Request Rejected' END,
        CASE
            WHEN p_decision = 'approved' THEN format('Your request to join %s has been approved. You now have access to your class dashboard.', COALESCE(v_classroom.name, 'your classroom'))
            ELSE format('Your request to join %s was declined by the Class Teacher.', COALESCE(v_classroom.name, 'the classroom'))
        END,
        'join_request',
        CASE WHEN p_decision = 'approved' THEN 'normal' ELSE 'high' END,
        'join_request',
        v_request.id,
        v_request.classroom_id,
        COALESCE(v_classroom.college_id, 'all')
    );
    PERFORM set_config('academio.teaching_request_rpc', '', true);
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_join_request(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_join_request(uuid, text) TO authenticated;

COMMIT;
