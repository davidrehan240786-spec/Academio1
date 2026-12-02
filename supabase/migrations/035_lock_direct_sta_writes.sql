-- ============================================================================
-- Migration 035: Lock Direct Writes on public.subject_teacher_assignments
--
-- Prerequisite: Migration 034 (two-table teaching approval workflow).
--
-- Purpose:
--   1. Close the direct-write bypass from Migration 021 where Admin and
--      Class Teacher had FOR ALL RLS policies on subject_teacher_assignments.
--   2. Enforce that ALL active allocation writes flow exclusively through
--      SECURITY DEFINER RPCs (respond_to_teaching_request / cancel_teaching_request).
--   3. Preserve SELECT access for Admin, Class Teacher, dual-role Class Teacher,
--      Subject Teacher, and enrolled Students within strict college isolation.
-- ============================================================================

BEGIN;

-- 1. Drop permissive FOR ALL policies from Migration 021
DROP POLICY IF EXISTS subject_teacher_assignments_admin_all ON public.subject_teacher_assignments;
DROP POLICY IF EXISTS subject_teacher_assignments_class_teacher_modify ON public.subject_teacher_assignments;

-- 2. Admin SELECT policy (college-scoped)
DROP POLICY IF EXISTS subject_teacher_assignments_admin_read ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_admin_read
    ON public.subject_teacher_assignments
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'admin'
        AND EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

-- 3. Teacher & Class Teacher SELECT policy (supports dual-role Class Teachers)
DROP POLICY IF EXISTS subject_teacher_assignments_teacher_read ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_teacher_read
    ON public.subject_teacher_assignments
    FOR SELECT
    TO authenticated
    USING (
        (
            (
                teacher_id = (SELECT auth.uid())
                AND public.current_app_role() IN ('subject_teacher', 'class_teacher')
            )
            OR public.is_class_teacher_of(classroom_id)
        )
        AND EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            JOIN public.subjects AS s ON s.id = subject_id
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
              AND (s.college_id IS NULL OR s.college_id = c.college_id)
        )
    );

-- 4. Revoke direct INSERT/UPDATE/DELETE privileges from authenticated;
--    mutations must go through SECURITY DEFINER RPCs (respond_to_teaching_request,
--    cancel_teaching_request, admin_remove_subject_teacher).
REVOKE INSERT, UPDATE, DELETE ON public.subject_teacher_assignments FROM authenticated;
GRANT SELECT ON public.subject_teacher_assignments TO authenticated;

COMMIT;
