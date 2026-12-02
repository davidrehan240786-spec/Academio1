-- ============================================================================
-- Migration 037: Dual-Role Class Teacher RLS for public.assignment_submissions
--
-- Root cause:
--   Migration 013 restricted submissions_subject_teacher_select and
--   submissions_subject_teacher_update to current_app_role() = 'subject_teacher'.
--   A dual-role Class Teacher with an accepted allocation in another classroom
--   (via subject_teacher_assignments) received 403 Forbidden when viewing or
--   grading submissions for that subject.
--
-- Fix:
--   Allow both 'subject_teacher' and 'class_teacher' on SELECT/UPDATE strictly
--   when they hold an accepted allocation (is_subject_teacher_of) and the
--   assignment's classroom belongs to their authorized college tenant.
--   Preserves coordinated-classroom policies, student ownership policies,
--   and admin policies.
-- ============================================================================

BEGIN;

DROP POLICY IF EXISTS submissions_subject_teacher_select ON public.assignment_submissions;
CREATE POLICY submissions_subject_teacher_select
    ON public.assignment_submissions
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND EXISTS (
            SELECT 1
            FROM public.assignments AS a
            JOIN public.classrooms AS c ON c.id = a.classroom_id
            WHERE a.id = assignment_id
              AND public.is_subject_teacher_of(a.classroom_id, a.subject_id)
              AND public.is_authorized_for_college(c.college_id)
        )
    );

DROP POLICY IF EXISTS submissions_subject_teacher_update ON public.assignment_submissions;
CREATE POLICY submissions_subject_teacher_update
    ON public.assignment_submissions
    FOR UPDATE
    TO authenticated
    USING (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND EXISTS (
            SELECT 1
            FROM public.assignments AS a
            JOIN public.classrooms AS c ON c.id = a.classroom_id
            WHERE a.id = assignment_id
              AND public.is_subject_teacher_of(a.classroom_id, a.subject_id)
              AND public.is_authorized_for_college(c.college_id)
        )
    )
    WITH CHECK (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND EXISTS (
            SELECT 1
            FROM public.assignments AS a
            JOIN public.classrooms AS c ON c.id = a.classroom_id
            WHERE a.id = assignment_id
              AND public.is_subject_teacher_of(a.classroom_id, a.subject_id)
              AND public.is_authorized_for_college(c.college_id)
        )
    );

COMMIT;
