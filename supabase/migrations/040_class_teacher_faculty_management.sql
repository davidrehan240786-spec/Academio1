-- ============================================================================
-- Migration 040: Class Teacher Scoped Subject Teacher Management
--
-- Enables active Class Teachers to:
-- 1. View both active and inactive/suspended Subject Teachers in their same
--    authorized college (so deactivated faculty can be reactivated).
-- 2. Edit permitted profile fields (display_name, phone, department, usn)
--    for same-college Subject Teachers only (never Admins, Class Teachers,
--    cross-college faculty, or role/college fields).
-- 3. Activate or deactivate same-college Subject Teachers only (never self,
--    Admins, Class Teachers, or cross-college faculty).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Update can_view_profile() so Class Teachers can see inactive/suspended
--    Subject Teachers in their own college for reactivation & management.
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

        -- 5. Active Class Teachers can view students with pending join requests in assigned classrooms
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
              AND (sp.college IS NULL OR sp.college = c.college_id)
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
                  AND target.status = 'active'
                  AND (
                      caller.college IS NULL
                      OR caller.college = 'all'
                      OR caller.college = target.college
                      OR target.college IS NULL
                  )
            )
        )

        -- 7. Active Class Teachers can view same-college Subject Teachers regardless of status
        OR (
            public.current_app_role() = 'class_teacher'
            AND EXISTS (
                SELECT 1
                FROM public.profiles AS caller
                JOIN public.profiles AS target ON target.id = p_profile_id
                WHERE caller.id = (SELECT auth.uid())
                  AND caller.status = 'active'
                  AND target.role = 'subject_teacher'
                  AND caller.college IS NOT NULL
                  AND target.college IS NOT NULL
                  AND caller.college = target.college
            )
        );
$$;

REVOKE ALL ON FUNCTION public.can_view_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. RPC: coordinator_update_faculty_profile()
--    Allows an active Admin or Class Teacher to edit permitted fields of a
--    Subject Teacher within their authorized college tenant.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.coordinator_update_faculty_profile(
    p_target_user_id uuid,
    p_display_name text DEFAULT NULL,
    p_phone text DEFAULT NULL,
    p_department text DEFAULT NULL,
    p_usn text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller public.profiles;
    v_target public.profiles;
    v_updated public.profiles;
    v_clean_name text;
    v_clean_phone text;
    v_clean_dept text;
    v_clean_usn text;
BEGIN
    SELECT * INTO v_caller
    FROM public.profiles
    WHERE id = (SELECT auth.uid());

    IF NOT FOUND OR v_caller.status <> 'active' OR v_caller.role NOT IN ('admin', 'class_teacher') THEN
        RAISE EXCEPTION 'Access denied. Only active administrators or class teachers can edit faculty profiles.';
    END IF;

    SELECT * INTO v_target
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target faculty profile not found.';
    END IF;

    IF v_target.role <> 'subject_teacher' THEN
        RAISE EXCEPTION 'Access denied. Only Subject Teacher profiles can be managed through this operation.';
    END IF;

    IF v_caller.role = 'admin' THEN
        IF NOT public.is_authorized_for_college(v_target.college) THEN
            RAISE EXCEPTION 'Access denied. Target faculty belongs to a different college.';
        END IF;
    ELSE
        IF v_caller.college IS NULL OR v_target.college IS NULL OR v_caller.college <> v_target.college THEN
            RAISE EXCEPTION 'Access denied. Class Teachers can only edit Subject Teachers in their own college.';
        END IF;
    END IF;

    IF p_display_name IS NOT NULL THEN
        v_clean_name := trim(p_display_name);
        IF v_clean_name = '' THEN
            RAISE EXCEPTION 'Faculty display name cannot be empty.';
        END IF;
    END IF;

    IF p_phone IS NOT NULL THEN
        v_clean_phone := trim(p_phone);
        IF v_clean_phone <> '' AND (length(v_clean_phone) < 7 OR length(v_clean_phone) > 20) THEN
            RAISE EXCEPTION 'Invalid phone format. Must be 7 to 20 characters.';
        END IF;
    END IF;

    IF p_department IS NOT NULL THEN
        v_clean_dept := trim(p_department);
    END IF;

    IF p_usn IS NOT NULL THEN
        v_clean_usn := upper(trim(p_usn));
        IF v_clean_usn <> '' AND v_clean_usn !~ '^[0-9A-Z]{3,25}$' THEN
            RAISE EXCEPTION 'Invalid faculty identifier format. Must be 3 to 25 alphanumeric characters.';
        END IF;
    END IF;

    UPDATE public.profiles
    SET
        display_name = CASE WHEN p_display_name IS NULL THEN display_name ELSE v_clean_name END,
        phone = CASE WHEN p_phone IS NULL THEN phone WHEN v_clean_phone = '' THEN NULL ELSE v_clean_phone END,
        department = CASE WHEN p_department IS NULL THEN department WHEN v_clean_dept = '' THEN NULL ELSE v_clean_dept END,
        usn = CASE WHEN p_usn IS NULL THEN usn WHEN v_clean_usn = '' THEN NULL ELSE v_clean_usn END,
        updated_at = now()
    WHERE id = p_target_user_id
    RETURNING * INTO v_updated;

    RETURN jsonb_build_object(
        'id', v_updated.id,
        'display_name', v_updated.display_name,
        'phone', v_updated.phone,
        'department', v_updated.department,
        'usn', v_updated.usn,
        'role', v_updated.role,
        'status', v_updated.status,
        'college', v_updated.college,
        'updated_at', v_updated.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.coordinator_update_faculty_profile(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.coordinator_update_faculty_profile(uuid, text, text, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. RPC: coordinator_toggle_faculty_status()
--    Allows an active Admin or Class Teacher to activate/deactivate a
--    Subject Teacher within their authorized college tenant.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.coordinator_toggle_faculty_status(
    p_target_user_id uuid,
    p_new_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller public.profiles;
    v_target public.profiles;
    v_updated public.profiles;
    v_clean_status text;
BEGIN
    SELECT * INTO v_caller
    FROM public.profiles
    WHERE id = (SELECT auth.uid());

    IF NOT FOUND OR v_caller.status <> 'active' OR v_caller.role NOT IN ('admin', 'class_teacher') THEN
        RAISE EXCEPTION 'Access denied. Only active administrators or class teachers can update faculty status.';
    END IF;

    IF p_target_user_id = (SELECT auth.uid()) THEN
        RAISE EXCEPTION 'You cannot change your own account status.';
    END IF;

    v_clean_status := lower(trim(COALESCE(p_new_status, '')));
    IF v_clean_status NOT IN ('active', 'inactive', 'suspended') THEN
        RAISE EXCEPTION 'Invalid status: %. Must be active, inactive, or suspended.', p_new_status;
    END IF;

    SELECT * INTO v_target
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target faculty profile not found.';
    END IF;

    IF v_target.role <> 'subject_teacher' THEN
        RAISE EXCEPTION 'Access denied. Class Teachers can only manage Subject Teacher account status.';
    END IF;

    IF v_caller.role = 'admin' THEN
        IF NOT public.is_authorized_for_college(v_target.college) THEN
            RAISE EXCEPTION 'Access denied. Target faculty belongs to a different college.';
        END IF;
    ELSE
        IF v_caller.college IS NULL OR v_target.college IS NULL OR v_caller.college <> v_target.college THEN
            RAISE EXCEPTION 'Access denied. Class Teachers can only manage Subject Teachers in their own college.';
        END IF;
    END IF;

    UPDATE public.profiles
    SET
        status = v_clean_status,
        updated_at = now()
    WHERE id = p_target_user_id
    RETURNING * INTO v_updated;

    RETURN jsonb_build_object(
        'id', v_updated.id,
        'display_name', v_updated.display_name,
        'role', v_updated.role,
        'status', v_updated.status,
        'college', v_updated.college,
        'updated_at', v_updated.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.coordinator_toggle_faculty_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.coordinator_toggle_faculty_status(uuid, text) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
