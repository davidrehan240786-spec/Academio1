-- ============================================================================
-- Migration 039: Harden public.timetables & public.subject_assessment_configs RLS
--
-- Fixes two multi-tenant / role-scoping RLS gaps:
-- 1. public.timetables:
--    - Drops the overly broad FOR ALL policy "timetables_admin_and_coordinator_modify"
--      from Migration 032, which bypassed college isolation on SELECT (overriding
--      Migration 033's timetables_select_policy) as well as INSERT/UPDATE/DELETE.
--    - Replaces it with explicit INSERT, UPDATE, DELETE policies that restrict
--      Admin and Class Teacher writes to classrooms within their authorized
--      college (public.is_authorized_for_college(c.college_id)).
--    - Preserves Migration 033's "timetables_select_policy" for Admin,
--      Class Teacher, Subject Teacher, and enrolled Student read access.
--
-- 2. public.subject_assessment_configs:
--    - Updates "sac_scoped_select", "sac_coordinator_insert",
--      "sac_coordinator_update", and "sac_coordinator_delete" from Migration 031
--      to enforce college isolation via public.is_authorized_for_college(c.college_id)
--      on the parent classroom.
--    - Restricts writes strictly to authorized Admins and assigned Class Teachers
--      while preserving Subject Teacher and enrolled Student read access.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. public.timetables
-- ============================================================================

ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "timetables_admin_and_coordinator_modify" ON public.timetables;

DROP POLICY IF EXISTS "timetables_insert_policy" ON public.timetables;
CREATE POLICY "timetables_insert_policy"
    ON public.timetables
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
        AND (
            public.current_app_role() = 'admin'
            OR public.is_class_teacher_of(classroom_id)
        )
    );

DROP POLICY IF EXISTS "timetables_update_policy" ON public.timetables;
CREATE POLICY "timetables_update_policy"
    ON public.timetables
    FOR UPDATE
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
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
        AND (
            public.current_app_role() = 'admin'
            OR public.is_class_teacher_of(classroom_id)
        )
    );

DROP POLICY IF EXISTS "timetables_delete_policy" ON public.timetables;
CREATE POLICY "timetables_delete_policy"
    ON public.timetables
    FOR DELETE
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
        )
    );

-- ============================================================================
-- 2. public.subject_assessment_configs
-- ============================================================================

ALTER TABLE public.subject_assessment_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sac_scoped_select" ON public.subject_assessment_configs;
CREATE POLICY "sac_scoped_select"
    ON public.subject_assessment_configs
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
            OR public.is_subject_teacher_of(classroom_id, subject_id)
            OR public.is_student_enrolled(classroom_id, (SELECT auth.uid()))
        )
    );

DROP POLICY IF EXISTS "sac_coordinator_insert" ON public.subject_assessment_configs;
CREATE POLICY "sac_coordinator_insert"
    ON public.subject_assessment_configs
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
        AND (
            public.current_app_role() = 'admin'
            OR public.is_class_teacher_of(classroom_id)
        )
    );

DROP POLICY IF EXISTS "sac_coordinator_update" ON public.subject_assessment_configs;
CREATE POLICY "sac_coordinator_update"
    ON public.subject_assessment_configs
    FOR UPDATE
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
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
        AND (
            public.current_app_role() = 'admin'
            OR public.is_class_teacher_of(classroom_id)
        )
    );

DROP POLICY IF EXISTS "sac_coordinator_delete" ON public.subject_assessment_configs;
CREATE POLICY "sac_coordinator_delete"
    ON public.subject_assessment_configs
    FOR DELETE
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
        )
    );

COMMIT;

NOTIFY pgrst, 'reload schema';
