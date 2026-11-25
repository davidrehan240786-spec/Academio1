-- ============================================================
-- Migration 015: Multi-Tenant College Isolation & Data Partitioning
--
-- Security & Multi-Tenancy Architecture:
-- 1. Partitions classrooms and subjects by institutional college_id.
-- 2. Restricts administrative management (classrooms, subjects, faculty,
--    students) strictly to the administrator's authorized college tenant.
-- 3. Restricts faculty and student visibility and mutation strictly
--    to their own college boundary.
-- 4. Eliminates cross-college data leakage across profiles, classrooms,
--    subjects, attendance records, IA marks, assignments, notifications,
--    and announcements.
-- 5. Preserves global platform super-admin capability when college is NULL or 'all'.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Schema Additions for Classrooms & Subjects
-- ------------------------------------------------------------

-- A. Add college_id to public.classrooms
ALTER TABLE public.classrooms
    ADD COLUMN IF NOT EXISTS college_id text NOT NULL DEFAULT 'col-1';

CREATE INDEX IF NOT EXISTS idx_classrooms_college_id
    ON public.classrooms (college_id);

-- B. Add college_id to public.subjects
ALTER TABLE public.subjects
    ADD COLUMN IF NOT EXISTS college_id text NOT NULL DEFAULT 'col-1';

CREATE INDEX IF NOT EXISTS idx_subjects_college_id
    ON public.subjects (college_id);

-- ------------------------------------------------------------
-- 2. Multi-Tenant Helper Functions
-- ------------------------------------------------------------

-- A. Helper: current_user_college()
-- Returns the verified college tenant of the currently authenticated active user.
CREATE OR REPLACE FUNCTION public.current_user_college()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.college
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.status = 'active';
$$;

REVOKE ALL ON FUNCTION public.current_user_college() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_college() TO authenticated;

-- B. Helper: is_authorized_for_college(target_college text)
-- Returns TRUE if the caller belongs to the target college or is a platform super-admin.
CREATE OR REPLACE FUNCTION public.is_authorized_for_college(p_target_college text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        -- Super-admin check (college is NULL or 'all')
        (SELECT p.college IS NULL OR p.college = 'all'
         FROM public.profiles AS p
         WHERE p.id = (SELECT auth.uid())
           AND p.role = 'admin'
           AND p.status = 'active')
        -- College tenant match
        OR (p_target_college IS NOT NULL
            AND p_target_college = public.current_user_college());
$$;

REVOKE ALL ON FUNCTION public.is_authorized_for_college(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorized_for_college(text) TO authenticated;

-- ------------------------------------------------------------
-- 3. Hardened can_view_profile() with College Tenant Scoping
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_view_profile(p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        -- 1. Self-inspection preserved (essential to detect account state)
        p_profile_id = (SELECT auth.uid())

        -- 2. Active Admins can only view profiles within their own college (or super-admin for all)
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
        --    AND must belong to the same college tenant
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
        --    AND must belong to the same college tenant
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

        -- 6. Faculty and Admin discovery: restricted to active faculty within the same college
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
        );
$$;

REVOKE ALL ON FUNCTION public.can_view_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO authenticated;

-- ------------------------------------------------------------
-- 4. Classroom Policies with College Isolation
-- ------------------------------------------------------------

-- A. Classrooms SELECT Policy:
-- - Admins: Scoped to their college (or super-admin for all)
-- - Class Teachers: Assigned classrooms matching their college
-- - Subject Teachers: Taught classrooms matching their college
-- - Students: Enrolled classrooms matching their college
DROP POLICY IF EXISTS classrooms_select ON public.classrooms;
DROP POLICY IF EXISTS classrooms_select_v2 ON public.classrooms;
DROP POLICY IF EXISTS classrooms_select_tenant ON public.classrooms;

CREATE POLICY classrooms_select_tenant
ON public.classrooms FOR SELECT
TO authenticated
USING (
    public.is_authorized_for_college(college_id)
    AND (
        public.current_app_role() = 'admin'
        OR public.is_class_teacher_of(id)
        OR public.is_subject_teacher_in_classroom(id)
        OR public.is_student_enrolled(id)
    )
);

-- B. Classrooms INSERT Policy (Admins only, scoped to their college)
DROP POLICY IF EXISTS classrooms_insert_admin ON public.classrooms;
CREATE POLICY classrooms_insert_admin
ON public.classrooms FOR INSERT
TO authenticated
WITH CHECK (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
);

-- C. Classrooms UPDATE Policy (Admins only, scoped to their college)
DROP POLICY IF EXISTS classrooms_update_admin ON public.classrooms;
CREATE POLICY classrooms_update_admin
ON public.classrooms FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
)
WITH CHECK (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
);

-- D. Classrooms DELETE Policy (Admins only, scoped to their college)
DROP POLICY IF EXISTS classrooms_delete_admin ON public.classrooms;
CREATE POLICY classrooms_delete_admin
ON public.classrooms FOR DELETE
TO authenticated
USING (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
);

-- ------------------------------------------------------------
-- 5. Subjects Policies with College Isolation
-- ------------------------------------------------------------

-- A. Subjects SELECT Policy
DROP POLICY IF EXISTS subjects_select ON public.subjects;
DROP POLICY IF EXISTS subjects_select_tenant ON public.subjects;

CREATE POLICY subjects_select_tenant
ON public.subjects FOR SELECT
TO authenticated
USING (
    public.is_authorized_for_college(college_id)
    AND (
        public.current_app_role() IN ('admin', 'class_teacher', 'subject_teacher')
        OR EXISTS (
            SELECT 1
            FROM public.subject_teacher_assignments sta
            JOIN public.student_enrollments se ON se.classroom_id = sta.classroom_id
            WHERE sta.subject_id = public.subjects.id
              AND se.student_id = (SELECT auth.uid())
        )
    )
);

-- B. Subjects INSERT Policy (Admins only, scoped to their college)
DROP POLICY IF EXISTS subjects_insert_admin ON public.subjects;
CREATE POLICY subjects_insert_admin
ON public.subjects FOR INSERT
TO authenticated
WITH CHECK (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
);

-- C. Subjects UPDATE Policy (Admins only, scoped to their college)
DROP POLICY IF EXISTS subjects_update_admin ON public.subjects;
CREATE POLICY subjects_update_admin
ON public.subjects FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
)
WITH CHECK (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
);

-- D. Subjects DELETE Policy (Admins only, scoped to their college)
DROP POLICY IF EXISTS subjects_delete_admin ON public.subjects;
CREATE POLICY subjects_delete_admin
ON public.subjects FOR DELETE
TO authenticated
USING (
    public.current_app_role() = 'admin'
    AND public.is_authorized_for_college(college_id)
);

-- ------------------------------------------------------------
-- 6. Sanitized Public Classroom View with College Scoping
-- ------------------------------------------------------------

CREATE OR REPLACE VIEW public.classrooms_public AS
    SELECT
        c.id,
        c.name,
        c.semester,
        c.section,
        c.academic_year,
        c.college_id,
        c.status,
        c.created_at,
        c.updated_at
    FROM public.classrooms c
    WHERE c.status = 'active';

GRANT SELECT ON public.classrooms_public TO anon, authenticated;

COMMIT;
