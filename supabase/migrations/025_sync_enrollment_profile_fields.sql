-- ============================================================
-- Academio Database Migration
-- Version: 025
-- Description: Sync student profile semester and section when enrolled
--              via public.enroll_student_in_classroom() so student
--              classroom panels reflect the assigned section immediately.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.enroll_student_in_classroom(
    p_classroom_id uuid,
    p_student_id uuid
)
RETURNS public.student_enrollments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
    v_classroom public.classrooms%ROWTYPE;
    v_student_role text;
    v_student_status text;
    v_student_college text;
    v_target_semester integer;
    v_enrollment public.student_enrollments;
BEGIN
    v_role := COALESCE(public.current_app_role(), '');
    IF v_role NOT IN ('admin', 'class_teacher', 'subject_teacher') THEN
        RAISE EXCEPTION 'Access denied. Only administrators and teachers can enroll students.';
    END IF;

    SELECT * INTO v_classroom
    FROM public.classrooms AS c
    WHERE c.id = p_classroom_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target classroom not found.';
    END IF;

    IF v_classroom.status <> 'active' THEN
        RAISE EXCEPTION 'Target classroom is not active.';
    END IF;

    IF NOT public.is_authorized_for_college(v_classroom.college_id) THEN
        RAISE EXCEPTION 'Access denied. Classroom belongs to another college tenant.';
    END IF;

    IF v_role = 'class_teacher' AND NOT public.is_class_teacher_of(p_classroom_id) THEN
        RAISE EXCEPTION 'Access denied. Class teachers can only enroll students in their assigned classroom.';
    END IF;

    IF v_role = 'subject_teacher' AND NOT public.is_subject_teacher_in_classroom(p_classroom_id) THEN
        RAISE EXCEPTION 'Access denied. Subject teachers can only enroll students in their authorized classrooms.';
    END IF;

    SELECT p.role, p.status, p.college
    INTO v_student_role, v_student_status, v_student_college
    FROM public.profiles AS p
    WHERE p.id = p_student_id;

    IF v_student_role IS NULL THEN
        RAISE EXCEPTION 'Student profile not found.';
    END IF;

    IF v_student_role <> 'student' THEN
        RAISE EXCEPTION 'Only accounts with the student role can be enrolled in a classroom.';
    END IF;

    IF v_student_status <> 'active' THEN
        RAISE EXCEPTION 'Cannot enroll an inactive or suspended student account.';
    END IF;

    IF v_student_college IS DISTINCT FROM v_classroom.college_id THEN
        RAISE EXCEPTION 'Access denied. Student belongs to a different college tenant.';
    END IF;

    INSERT INTO public.student_enrollments (classroom_id, student_id)
    VALUES (p_classroom_id, p_student_id)
    ON CONFLICT (classroom_id, student_id) DO UPDATE SET enrolled_at = public.student_enrollments.enrolled_at
    RETURNING * INTO v_enrollment;

    v_target_semester := NULLIF(regexp_replace(COALESCE(v_classroom.semester, ''), '[^0-9]', '', 'g'), '')::integer;

    UPDATE public.profiles
    SET semester = COALESCE(v_target_semester, semester),
        section = v_classroom.section,
        updated_at = now()
    WHERE id = p_student_id;

    RETURN v_enrollment;
END;
$$;

REVOKE ALL ON FUNCTION public.enroll_student_in_classroom(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enroll_student_in_classroom(uuid, uuid) TO authenticated;

COMMIT;
