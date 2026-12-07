-- ============================================================
-- Migration 044: Scoped Student Classroom Faculty Lookup RPC
--
-- Allows an enrolled student (or authorized staff) to resolve the
-- accepted Subject Teacher's identity and display_name for each
-- (classroom_id, subject_id) in their enrolled classroom without
-- weakening broad public.profiles RLS policies or exposing
-- unrelated faculty profiles or sensitive fields.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_student_classroom_faculty(
    p_classroom_id uuid
)
RETURNS TABLE (
    classroom_id uuid,
    subject_id   uuid,
    teacher_id   uuid,
    teacher_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
BEGIN
    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_classroom_id IS NULL THEN
        RETURN;
    END IF;

    IF NOT (
        public.is_student_enrolled(p_classroom_id, v_caller_id)
        OR public.is_class_teacher_of(p_classroom_id)
        OR public.is_subject_teacher_in_classroom(p_classroom_id)
        OR public.current_app_role() = 'admin'
    ) THEN
        RAISE EXCEPTION 'Not authorized to view faculty allocations for this classroom.';
    END IF;

    RETURN QUERY
    SELECT
        sta.classroom_id,
        sta.subject_id,
        sta.teacher_id,
        p.display_name AS teacher_name
    FROM public.subject_teacher_assignments AS sta
    JOIN public.profiles AS p
      ON p.id = sta.teacher_id
    WHERE sta.classroom_id = p_classroom_id
      AND p.display_name IS NOT NULL
      AND trim(p.display_name) <> '';
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_classroom_faculty(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_classroom_faculty(uuid) TO authenticated;

COMMIT;
