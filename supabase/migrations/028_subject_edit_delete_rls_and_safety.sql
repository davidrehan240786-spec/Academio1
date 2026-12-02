-- ============================================================
-- Migration 028: Subject Edit & Delete RLS + Linked Record Protection
-- ============================================================
-- 1. Allows Admins (college-scoped), Class Teachers (assigned-classroom-scoped),
--    and Subject Teachers (assigned-subject-scoped) to update and delete
--    subjects within their authorized college tenant.
-- 2. Prevents deleting any subject linked to timetable periods, attendance
--    records, IA marks, assignment marks, assignments, or correction requests.
-- ============================================================

BEGIN;

-- 1. Helper function to check if the current user is authorized to manage a subject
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
                AND EXISTS (
                    SELECT 1
                    FROM public.subject_teacher_assignments sta
                    JOIN public.class_teacher_assignments cta
                      ON cta.classroom_id = sta.classroom_id
                    WHERE sta.subject_id = p_subject_id
                      AND cta.teacher_id = (SELECT auth.uid())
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

-- 2. Update RLS policies on public.subjects for UPDATE and DELETE
DROP POLICY IF EXISTS subjects_update_admin ON public.subjects;
DROP POLICY IF EXISTS subjects_update_authorized ON public.subjects;

CREATE POLICY subjects_update_authorized
ON public.subjects FOR UPDATE
TO authenticated
USING (
    public.can_manage_subject(id, college_id)
)
WITH CHECK (
    public.can_manage_subject(id, college_id)
);

DROP POLICY IF EXISTS subjects_delete_admin ON public.subjects;
DROP POLICY IF EXISTS subjects_delete_authorized ON public.subjects;

CREATE POLICY subjects_delete_authorized
ON public.subjects FOR DELETE
TO authenticated
USING (
    public.can_manage_subject(id, college_id)
);

-- 3. Trigger to prevent deletion if linked to academic records
CREATE OR REPLACE FUNCTION public.prevent_subject_delete_if_linked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_links text[] := ARRAY[]::text[];
    v_exists boolean := false;
BEGIN
    IF EXISTS (SELECT 1 FROM public.attendance_records WHERE subject_id = OLD.id LIMIT 1) THEN
        v_links := array_append(v_links, 'attendance records');
    END IF;

    IF EXISTS (SELECT 1 FROM public.ia_marks WHERE subject_id = OLD.id LIMIT 1) THEN
        v_links := array_append(v_links, 'IA marks');
    END IF;

    IF EXISTS (SELECT 1 FROM public.assignment_marks WHERE subject_id = OLD.id LIMIT 1) THEN
        v_links := array_append(v_links, 'assignment marks');
    END IF;

    IF to_regclass('public.timetables') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.timetables WHERE subject_id = $1 LIMIT 1)'
            INTO v_exists USING OLD.id;
        IF v_exists THEN
            v_links := array_append(v_links, 'timetable periods');
        END IF;
    END IF;

    IF to_regclass('public.assignments') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.assignments WHERE subject_id = $1 LIMIT 1)'
            INTO v_exists USING OLD.id;
        IF v_exists THEN
            v_links := array_append(v_links, 'assignments');
        END IF;
    END IF;

    IF to_regclass('public.student_correction_requests') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.student_correction_requests WHERE subject_id = $1 LIMIT 1)'
            INTO v_exists USING OLD.id;
        IF v_exists THEN
            v_links := array_append(v_links, 'correction requests');
        END IF;
    END IF;

    IF array_length(v_links, 1) IS NOT NULL AND array_length(v_links, 1) > 0 THEN
        RAISE EXCEPTION 'Cannot delete subject "%" (%) because it is linked to existing %.',
            OLD.name, OLD.code, array_to_string(v_links, ', ');
    END IF;

    RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_subject_delete_if_linked() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_prevent_subject_delete_if_linked ON public.subjects;
CREATE TRIGGER trg_prevent_subject_delete_if_linked
BEFORE DELETE ON public.subjects
FOR EACH ROW
EXECUTE FUNCTION public.prevent_subject_delete_if_linked();

COMMIT;
