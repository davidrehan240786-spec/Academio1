-- ============================================================================
-- Academio Database Migration
-- Version: 048
-- Description: Allow subject_teacher and class_teacher accounts with a pending
--              row in public.subject_teacher_assignment_requests to read the
--              target classroom metadata (via classrooms_public) within their
--              authorized college tenant so pending teaching requests hydrate
--              with real classroom names, semesters, and sections even when
--              the teacher has zero accepted assignments.
--              Keeps is_subject_teacher_in_classroom() strictly scoped to
--              accepted subject_teacher_assignments so student rosters,
--              attendance, and IA marks remain locked until accepted.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================================

BEGIN;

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
        OR (
            public.current_app_role() IN ('subject_teacher', 'class_teacher')
            AND EXISTS (
                SELECT 1
                FROM public.subject_teacher_assignment_requests AS r
                WHERE r.classroom_id = id
                  AND r.teacher_id = (SELECT auth.uid())
                  AND r.status = 'pending'
            )
        )
        OR (public.current_app_role() = 'student' AND public.is_student_enrolled(id))
    )
);

COMMIT;
