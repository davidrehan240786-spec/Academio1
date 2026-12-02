-- ============================================================================
-- Migration 031: Per-Subject Classroom Assessment Configurations
-- Persists Class Teacher / Admin per-subject IA test counts, IA max marks,
-- assignment max marks, passing rules, and attendance thresholds per classroom.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.subject_assessment_configs (
    id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id                  uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id                    uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    subject_code                  text NOT NULL,
    ia_test_count                 integer NOT NULL DEFAULT 3 CHECK (ia_test_count BETWEEN 1 AND 5),
    ia_max_marks                  integer NOT NULL DEFAULT 30 CHECK (ia_max_marks BETWEEN 1 AND 100),
    assignment_count              integer NOT NULL DEFAULT 2 CHECK (assignment_count BETWEEN 0 AND 10),
    assignment_max_marks          integer NOT NULL DEFAULT 20 CHECK (assignment_max_marks BETWEEN 1 AND 100),
    passing_marks_percent         integer NOT NULL DEFAULT 40 CHECK (passing_marks_percent BETWEEN 1 AND 100),
    attendance_shortage_threshold integer NOT NULL DEFAULT 75 CHECK (attendance_shortage_threshold BETWEEN 1 AND 100),
    is_marks_locked               boolean NOT NULL DEFAULT false,
    updated_by                    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at                    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (classroom_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_sac_classroom
    ON public.subject_assessment_configs (classroom_id);

ALTER TABLE public.subject_assessment_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sac_scoped_select ON public.subject_assessment_configs;
CREATE POLICY sac_scoped_select
ON public.subject_assessment_configs FOR SELECT
TO authenticated
USING (
    public.current_app_role() = 'admin'
    OR public.is_class_teacher_of(classroom_id)
    OR public.is_subject_teacher_of(classroom_id, subject_id)
    OR public.is_student_enrolled(classroom_id, (SELECT auth.uid()))
);

DROP POLICY IF EXISTS sac_coordinator_insert ON public.subject_assessment_configs;
CREATE POLICY sac_coordinator_insert
ON public.subject_assessment_configs FOR INSERT
TO authenticated
WITH CHECK (
    public.current_app_role() = 'admin'
    OR public.is_class_teacher_of(classroom_id)
);

DROP POLICY IF EXISTS sac_coordinator_update ON public.subject_assessment_configs;
CREATE POLICY sac_coordinator_update
ON public.subject_assessment_configs FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'admin'
    OR public.is_class_teacher_of(classroom_id)
)
WITH CHECK (
    public.current_app_role() = 'admin'
    OR public.is_class_teacher_of(classroom_id)
);

DROP POLICY IF EXISTS sac_coordinator_delete ON public.subject_assessment_configs;
CREATE POLICY sac_coordinator_delete
ON public.subject_assessment_configs FOR DELETE
TO authenticated
USING (
    public.current_app_role() = 'admin'
    OR public.is_class_teacher_of(classroom_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.subject_assessment_configs TO authenticated;

COMMIT;
