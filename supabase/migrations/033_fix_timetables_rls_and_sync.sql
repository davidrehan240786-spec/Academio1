-- ============================================================================
-- Migration 033: Fix public.timetables RLS & Classroom Tenant Sync
-- Ensures all authorized roles (Admin, Class Teacher, Subject Teacher, Student)
-- can read their authorized classroom timetables from public.timetables while
-- preserving strict multi-tenant college isolation and classroom scoping.
-- ============================================================================

BEGIN;

-- 1. Backfill timetables.college_id from parent classrooms.college_id so
--    legacy/saved rows never mismatch the parent classroom's tenant.
UPDATE public.timetables AS t
SET college_id = c.college_id
FROM public.classrooms AS c
WHERE t.classroom_id = c.id
  AND c.college_id IS NOT NULL
  AND (t.college_id IS NULL OR t.college_id <> c.college_id);

-- 2. Replace timetables_select_policy with classroom + tenant-scoped policy
--    matching classrooms_select_tenant (Migration 015).
DROP POLICY IF EXISTS "timetables_select_policy" ON public.timetables;
CREATE POLICY "timetables_select_policy"
    ON public.timetables
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
        AND (
            public.current_app_role() = 'admin'
            OR public.is_class_teacher_of(classroom_id)
            OR public.is_subject_teacher_in_classroom(classroom_id)
            OR teacher_id = (SELECT auth.uid())
            OR public.is_student_enrolled(classroom_id)
        )
    );

COMMIT;

NOTIFY pgrst, 'reload schema';
