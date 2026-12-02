-- ============================================================
-- Academio Database Migration
-- Version: 021
-- Description: Finalize Class Teacher & Multi-Tenant Permissions:
--              1. Tenant-scoped classrooms_public view (no anon access).
--              2. Minimum required column-level SELECT grants on profiles
--                 and classrooms with explicit revokes on sensitive columns.
--              3. Audit and harden all permissive RLS policies (USING & WITH CHECK)
--                 on student_enrollments and subject_teacher_assignments.
--              4. Compatible with Migration 020 (college_id, is_authorized_for_college,
--                 enrollments_subject_teacher_manage).
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Minimum Required Table & Column Grants for authenticated
-- Explicitly revoke table-level and sensitive column-level SELECT
-- privileges from PUBLIC, anon, and authenticated before granting
-- only the minimum required columns.
-- ------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO authenticated;

REVOKE ALL ON public.classrooms FROM PUBLIC, anon, authenticated;
REVOKE SELECT (join_code) ON public.classrooms FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.profiles FROM PUBLIC, anon;
REVOKE SELECT ON public.profiles FROM authenticated;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'profiles'
          AND column_name = 'guardian_name'
    ) THEN
        REVOKE SELECT (
            guardian_name,
            guardian_phone,
            guardian_email,
            guardian_relation,
            preferred_contact_method,
            guardian_alert_threshold
        ) ON public.profiles FROM PUBLIC, anon, authenticated;
    END IF;
END $$;

-- Classrooms: join_code remains strictly excluded from authenticated SELECT
GRANT SELECT (
    id,
    name,
    semester,
    section,
    academic_year,
    college_id,
    status,
    created_at,
    updated_at
) ON public.classrooms TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.classrooms TO authenticated;
GRANT ALL ON public.classrooms TO service_role;

-- Profiles: minimum required columns for authenticated UI & RLS
GRANT SELECT (
    id,
    display_name,
    avatar_url,
    role,
    department,
    usn,
    phone,
    college,
    semester,
    section,
    status,
    must_change_password,
    created_at,
    updated_at
) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- Assignment & enrollment tables
GRANT SELECT ON public.class_teacher_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subject_teacher_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_enrollments TO authenticated;

-- ------------------------------------------------------------
-- 2. Tenant-Scoped classrooms_public View (No anon Access)
-- Executes with owner privileges so join_code is never exposed,
-- while strictly filtering active classrooms to the caller's
-- authorized college tenant.
-- ------------------------------------------------------------
DROP VIEW IF EXISTS public.classrooms_public;

CREATE VIEW public.classrooms_public
WITH (security_invoker = false)
AS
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
FROM public.classrooms AS c
WHERE c.status = 'active'
  AND public.is_authorized_for_college(c.college_id);

GRANT SELECT ON public.classrooms_public TO authenticated;

-- ------------------------------------------------------------
-- 3. Classrooms & Class Teacher Assignments SELECT Policies
-- ------------------------------------------------------------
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
        OR (public.current_app_role() = 'student' AND public.is_student_enrolled(id))
    )
);

DROP POLICY IF EXISTS class_teacher_assignments_teacher_read ON public.class_teacher_assignments;
CREATE POLICY class_teacher_assignments_teacher_read
ON public.class_teacher_assignments FOR SELECT
TO authenticated
USING (
    teacher_id = (SELECT auth.uid())
    AND public.current_app_role() = 'class_teacher'
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
    )
);

-- ------------------------------------------------------------
-- 4. Audited & Hardened RLS on public.student_enrollments
-- Enforces tenant, role, and active-status checks in USING & WITH CHECK.
-- Preserves compatibility with Migration 020's enrollments_subject_teacher_manage.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS enrollments_admin_all ON public.student_enrollments;
CREATE POLICY enrollments_admin_all
ON public.student_enrollments FOR ALL
TO authenticated
USING (
    public.current_app_role() = 'admin'
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.profiles AS p ON p.id = student_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND p.role = 'student'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
)
WITH CHECK (
    public.current_app_role() = 'admin'
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.profiles AS p ON p.id = student_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND p.role = 'student'
          AND p.status = 'active'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
);

DROP POLICY IF EXISTS enrollments_class_teacher_read ON public.student_enrollments;
DROP POLICY IF EXISTS enrollments_class_teacher_manage ON public.student_enrollments;
CREATE POLICY enrollments_class_teacher_manage
ON public.student_enrollments FOR ALL
TO authenticated
USING (
    public.is_class_teacher_of(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.profiles AS p ON p.id = student_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND p.role = 'student'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
)
WITH CHECK (
    public.is_class_teacher_of(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.profiles AS p ON p.id = student_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND p.role = 'student'
          AND p.status = 'active'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
);

-- Drop legacy unscoped Subject Teacher read policy; enrollments_subject_teacher_manage
-- (Migration 020) already covers scoped SELECT/INSERT/UPDATE/DELETE with tenant isolation.
DROP POLICY IF EXISTS enrollments_subject_teacher_read ON public.student_enrollments;

DROP POLICY IF EXISTS enrollments_student_read ON public.student_enrollments;
CREATE POLICY enrollments_student_read
ON public.student_enrollments FOR SELECT
TO authenticated
USING (
    student_id = (SELECT auth.uid())
    AND public.current_app_role() = 'student'
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
    )
);

-- ------------------------------------------------------------
-- 5. Audited & Hardened RLS on public.subject_teacher_assignments
-- Enforces active role, same-college classroom/subject/teacher
-- in both USING and WITH CHECK.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS subject_teacher_assignments_admin_all ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_admin_all
ON public.subject_teacher_assignments FOR ALL
TO authenticated
USING (
    public.current_app_role() = 'admin'
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.subjects AS s ON s.id = subject_id
        JOIN public.profiles AS p ON p.id = teacher_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND s.college_id = c.college_id
          AND p.role = 'subject_teacher'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
)
WITH CHECK (
    public.current_app_role() = 'admin'
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.subjects AS s ON s.id = subject_id
        JOIN public.profiles AS p ON p.id = teacher_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND s.college_id = c.college_id
          AND p.role = 'subject_teacher'
          AND p.status = 'active'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
);

DROP POLICY IF EXISTS subject_teacher_assignments_class_teacher_modify ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_class_teacher_modify
ON public.subject_teacher_assignments FOR ALL
TO authenticated
USING (
    public.is_class_teacher_of(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.subjects AS s ON s.id = subject_id
        JOIN public.profiles AS p ON p.id = teacher_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND s.college_id = c.college_id
          AND p.role = 'subject_teacher'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
)
WITH CHECK (
    public.is_class_teacher_of(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.subjects AS s ON s.id = subject_id
        JOIN public.profiles AS p ON p.id = teacher_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND s.college_id = c.college_id
          AND p.role = 'subject_teacher'
          AND p.status = 'active'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
);

DROP POLICY IF EXISTS subject_teacher_assignments_teacher_read ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_teacher_read
ON public.subject_teacher_assignments FOR SELECT
TO authenticated
USING (
    (
        (teacher_id = (SELECT auth.uid()) AND public.current_app_role() = 'subject_teacher')
        OR public.is_class_teacher_of(classroom_id)
    )
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.subjects AS s ON s.id = subject_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND s.college_id = c.college_id
    )
);

DROP POLICY IF EXISTS "subject_teacher_assignments_enrolled_student_read" ON public.subject_teacher_assignments;
CREATE POLICY "subject_teacher_assignments_enrolled_student_read"
ON public.subject_teacher_assignments FOR SELECT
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
          AND s.college_id = c.college_id
    )
);

COMMIT;
