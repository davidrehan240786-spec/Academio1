-- ============================================================
-- Academio Database Migration
-- Version: 007
-- Description: Hardened Class Teacher permissions, scoped profile visibility,
--              classroom boundary enforcement, and academic monitoring policies.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Helper function: update can_view_profile
-- Scope profile visibility strictly to authorized roles:
--   a) Any user can view their own profile.
--   b) Admins can view all profiles.
--   c) Class Teachers can view profiles of students enrolled in their assigned classrooms.
--   d) Subject Teachers can view profiles of students enrolled in classrooms they teach.
--   e) Class Teachers can view profiles of students with join requests in their assigned classrooms.
--   f) Authenticated faculty/admins (admin, class_teacher, subject_teacher) can view
--      other faculty and admin profiles (e.g. for course allotment / directory).
--   * Security Enforcement: Students CANNOT view faculty profiles or other student profiles
--     through this function.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_view_profile(p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        p_profile_id = (SELECT auth.uid())
        OR public.current_app_role() = 'admin'
        -- Students enrolled in classrooms assigned to class teacher
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.class_teacher_assignments AS cta
              ON cta.classroom_id = e.classroom_id
            WHERE e.student_id = p_profile_id
              AND cta.teacher_id = (SELECT auth.uid())
        )
        -- Students enrolled in classrooms taught by subject teacher
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.subject_teacher_assignments AS sta
              ON sta.classroom_id = e.classroom_id
            WHERE e.student_id = p_profile_id
              AND sta.teacher_id = (SELECT auth.uid())
        )
        -- Students requesting to join classrooms assigned to class teacher
        OR EXISTS (
            SELECT 1
            FROM public.join_requests AS jr
            JOIN public.class_teacher_assignments AS cta
              ON cta.classroom_id = jr.classroom_id
            WHERE jr.student_id = p_profile_id
              AND cta.teacher_id = (SELECT auth.uid())
        )
        -- Only authenticated faculty or admin callers can view faculty/admin profiles
        OR (
            public.current_app_role() IN ('admin', 'class_teacher', 'subject_teacher')
            AND EXISTS (
                SELECT 1
                FROM public.profiles AS p
                WHERE p.id = p_profile_id
                  AND p.role IN ('admin', 'class_teacher', 'subject_teacher')
            )
        );
$$;

REVOKE ALL ON FUNCTION public.can_view_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO authenticated;

-- ------------------------------------------------------------
-- 2. Verification of Database Columns & Academic Monitoring Policies
-- Note: 'attendance_sessions' does not exist in Academio schema;
-- attendance records are stored directly in public.attendance_records.
-- Genuine columns verified:
--   - public.attendance_records: id, classroom_id, subject_id, date_attended, student_id, present, recorded_by, recorded_at
--   - public.ia_marks: id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at
--   - public.assignment_marks: id, classroom_id, subject_id, assignment_no, max_marks, student_id, marks_obtained, entered_by, entered_at
-- ------------------------------------------------------------

-- Attendance Records: Class Teachers have read-only inspection access for their classrooms
DROP POLICY IF EXISTS attendance_class_teacher_read ON public.attendance_records;
CREATE POLICY attendance_class_teacher_read
ON public.attendance_records FOR SELECT
USING (public.is_class_teacher_of(classroom_id));

-- IA Marks: Class Teachers have read-only monitoring access for their classrooms
DROP POLICY IF EXISTS ia_marks_class_teacher_read ON public.ia_marks;
CREATE POLICY ia_marks_class_teacher_read
ON public.ia_marks FOR SELECT
USING (public.is_class_teacher_of(classroom_id));

-- Assignment Marks: Class Teachers have read-only monitoring access for their classrooms
DROP POLICY IF EXISTS assignment_marks_class_teacher_read ON public.assignment_marks;
CREATE POLICY assignment_marks_class_teacher_read
ON public.assignment_marks FOR SELECT
USING (public.is_class_teacher_of(classroom_id));

-- ------------------------------------------------------------
-- 3. Subject Teacher Assignments RLS
-- Genuine columns: classroom_id, subject_id, teacher_id, assigned_at
-- Hardened: Only profiles with role = 'subject_teacher' can be assigned.
-- ------------------------------------------------------------

-- Recreate admin policy with strict role validation
DROP POLICY IF EXISTS subject_teacher_assignments_admin_all ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_admin_all
ON public.subject_teacher_assignments FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (
    public.current_app_role() = 'admin'
    AND EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = teacher_id
          AND p.role = 'subject_teacher'
    )
);

-- Class Teachers can allot/manage subject teachers in their assigned classrooms only
DROP POLICY IF EXISTS subject_teacher_assignments_class_teacher_modify ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_class_teacher_modify
ON public.subject_teacher_assignments FOR ALL
USING (public.is_class_teacher_of(classroom_id))
WITH CHECK (
    public.is_class_teacher_of(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = teacher_id
          AND p.role = 'subject_teacher'
    )
);

-- ------------------------------------------------------------
-- 4. Student Enrollments RLS
-- Genuine columns: classroom_id, student_id, enrolled_at
-- Hardened: Only profiles with role = 'student' can be enrolled.
-- ------------------------------------------------------------

-- Recreate admin policy with strict role validation
DROP POLICY IF EXISTS enrollments_admin_all ON public.student_enrollments;
CREATE POLICY enrollments_admin_all
ON public.student_enrollments FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (
    public.current_app_role() = 'admin'
    AND EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = student_id
          AND p.role = 'student'
    )
);

-- Replace class teacher read-only policy with scoped management policy
DROP POLICY IF EXISTS enrollments_class_teacher_read ON public.student_enrollments;
DROP POLICY IF EXISTS enrollments_class_teacher_manage ON public.student_enrollments;
CREATE POLICY enrollments_class_teacher_manage
ON public.student_enrollments FOR ALL
USING (public.is_class_teacher_of(classroom_id))
WITH CHECK (
    public.is_class_teacher_of(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = student_id
          AND p.role = 'student'
    )
);

-- ------------------------------------------------------------
-- 5. Ensure grants on affected tables
-- ------------------------------------------------------------

GRANT SELECT ON public.attendance_records TO authenticated;
GRANT SELECT ON public.ia_marks TO authenticated;
GRANT SELECT ON public.assignment_marks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subject_teacher_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_enrollments TO authenticated;

COMMIT;
