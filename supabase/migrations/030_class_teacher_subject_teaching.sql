-- ============================================================
-- Migration 030: Dual-Role Class Teacher Subject Teaching Support
-- ============================================================
-- 1. Allow admin_assign_subject_teacher() to assign both
--    'subject_teacher' and 'class_teacher' profiles (within college).
-- 2. Allow 'class_teacher' users to manage assignments for subjects
--    assigned to them via subject_teacher_assignments (in addition to
--    their coordinated classroom).
-- 3. Update can_manage_subject() to include subjects directly
--    assigned to a Class Teacher via subject_teacher_assignments.
-- ============================================================

BEGIN;

-- 1. Update admin_assign_subject_teacher to permit class_teacher + subject_teacher
CREATE OR REPLACE FUNCTION public.admin_assign_subject_teacher(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_teacher_id uuid
)
RETURNS public.subject_teacher_assignments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_assignment public.subject_teacher_assignments;
    v_teacher_role text;
    v_teacher_status text;
    v_teacher_college text;
    v_classroom_college text;
BEGIN
    -- 1. Caller verification
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can assign subject teachers.';
    END IF;

    -- 2. Lock classroom row to serialize concurrent subject assignments
    SELECT college_id INTO v_classroom_college
    FROM public.classrooms
    WHERE id = p_classroom_id AND status = 'active'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active classroom with ID % not found.', p_classroom_id;
    END IF;

    IF NOT public.is_authorized_for_college(v_classroom_college) THEN
        RAISE EXCEPTION 'Access denied. Target classroom belongs to another college tenant.';
    END IF;

    -- 3. Validate subject
    IF NOT EXISTS (
        SELECT 1 FROM public.subjects
        WHERE id = p_subject_id
    ) THEN
        RAISE EXCEPTION 'Subject with ID % not found.', p_subject_id;
    END IF;

    -- 4. Validate teacher profile
    SELECT role, status, college INTO v_teacher_role, v_teacher_status, v_teacher_college
    FROM public.profiles
    WHERE id = p_teacher_id;

    IF v_teacher_role IS NULL THEN
        RAISE EXCEPTION 'Teacher profile with ID % not found.', p_teacher_id;
    END IF;

    IF v_teacher_status <> 'active' THEN
        RAISE EXCEPTION 'Cannot assign suspended or inactive teacher (ID: %).', p_teacher_id;
    END IF;

    IF v_teacher_role NOT IN ('subject_teacher', 'class_teacher') THEN
        RAISE EXCEPTION 'Assigned user must have the subject_teacher or class_teacher role (current role: %).', v_teacher_role;
    END IF;

    IF v_teacher_college IS NOT NULL AND v_classroom_college IS NOT NULL AND v_teacher_college <> v_classroom_college THEN
        RAISE EXCEPTION 'Access denied. Teacher belongs to a different college tenant.';
    END IF;

    -- 5. Enforce 1:1 teacher per classroom-subject pair
    DELETE FROM public.subject_teacher_assignments
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id;

    -- 6. Insert new assignment
    INSERT INTO public.subject_teacher_assignments (
        classroom_id,
        subject_id,
        teacher_id,
        assigned_at
    ) VALUES (
        p_classroom_id,
        p_subject_id,
        p_teacher_id,
        now()
    )
    RETURNING * INTO v_assignment;

    RETURN v_assignment;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_subject_teacher(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_assign_subject_teacher(uuid, uuid, uuid) TO authenticated;

-- 2. Update can_manage_subject to include subjects directly assigned to a Class Teacher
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

-- 3. Update validate_assignment_scope trigger function for dual-role Class Teachers
CREATE OR REPLACE FUNCTION public.validate_assignment_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
    v_status text;
    v_college text;
    v_subject_valid boolean;
BEGIN
    SELECT role, status, college INTO v_role, v_status, v_college
    FROM public.profiles
    WHERE id = auth.uid();

    IF v_role IS NULL OR v_status <> 'active' THEN
        RAISE EXCEPTION 'Only active authenticated users can create assignments';
    END IF;

    IF v_role NOT IN ('admin', 'class_teacher', 'subject_teacher') THEN
        RAISE EXCEPTION 'Students are not permitted to create or modify assignments';
    END IF;

    IF NEW.college_id IS NULL THEN
        NEW.college_id := v_college;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.subjects WHERE id = NEW.subject_id
    ) INTO v_subject_valid;

    IF NOT v_subject_valid THEN
        RAISE EXCEPTION 'Target subject does not exist';
    END IF;

    IF v_role = 'class_teacher' THEN
        IF NOT (
            public.is_class_teacher_of(NEW.classroom_id)
            OR public.is_subject_teacher_of(NEW.classroom_id, NEW.subject_id)
        ) THEN
            RAISE EXCEPTION 'Class teachers can only publish assignments for their assigned classroom or assigned subjects';
        END IF;
    ELSIF v_role = 'subject_teacher' THEN
        IF NOT public.is_subject_teacher_of(NEW.classroom_id, NEW.subject_id) THEN
            RAISE EXCEPTION 'Subject teachers can only publish assignments for their assigned classroom and subject';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_assignment_scope() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_assignment_scope() TO authenticated;

-- 4. Update assignments RLS policies for subject-teaching Class Teachers
DROP POLICY IF EXISTS assignments_subject_teacher_select ON public.assignments;
CREATE POLICY assignments_subject_teacher_select
ON public.assignments FOR SELECT
TO authenticated
USING (
    public.current_app_role() IN ('subject_teacher', 'class_teacher')
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND (
        college_id IS NULL
        OR college_id = 'all'
        OR college_id = (SELECT college FROM public.profiles WHERE id = auth.uid())
    )
);

DROP POLICY IF EXISTS assignments_subject_teacher_insert ON public.assignments;
CREATE POLICY assignments_subject_teacher_insert
ON public.assignments FOR INSERT
TO authenticated
WITH CHECK (
    public.current_app_role() IN ('subject_teacher', 'class_teacher')
    AND public.is_subject_teacher_of(classroom_id, subject_id)
);

DROP POLICY IF EXISTS assignments_subject_teacher_update ON public.assignments;
CREATE POLICY assignments_subject_teacher_update
ON public.assignments FOR UPDATE
TO authenticated
USING (
    public.current_app_role() IN ('subject_teacher', 'class_teacher')
    AND public.is_subject_teacher_of(classroom_id, subject_id)
)
WITH CHECK (
    public.current_app_role() IN ('subject_teacher', 'class_teacher')
    AND public.is_subject_teacher_of(classroom_id, subject_id)
);

DROP POLICY IF EXISTS assignments_subject_teacher_delete ON public.assignments;
CREATE POLICY assignments_subject_teacher_delete
ON public.assignments FOR DELETE
TO authenticated
USING (
    public.current_app_role() IN ('subject_teacher', 'class_teacher')
    AND public.is_subject_teacher_of(classroom_id, subject_id)
);

COMMIT;
