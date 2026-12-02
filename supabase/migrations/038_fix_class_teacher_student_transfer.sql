-- ============================================================================
-- Migration 038: Fix Class Teacher Student Transfer Scope
--
-- Root cause:
--   Migration 023 required Class Teachers calling transfer_student_classroom()
--   to be assigned to BOTH the source classroom AND the target classroom.
--   Since a Class Teacher coordinates one classroom, transferring a student
--   out to another active classroom in the same college always failed.
--
-- Fix:
--   - Admin: unchanged (may transfer any active student within authorized college).
--   - Class Teacher: must be assigned to the student's current/source classroom
--     (is_class_teacher_of(source_classroom_id)), and target classroom must be
--     active and in the same authorized college. Target classroom assignment is
--     NOT required. Cross-college transfers remain strictly blocked.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.transfer_student_classroom(
    p_student_id uuid,
    p_target_classroom_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_role text;
    v_target_class public.classrooms%ROWTYPE;
    v_student_profile public.profiles%ROWTYPE;
    v_target_semester integer;
BEGIN
    v_caller_role := COALESCE(public.current_app_role(), '');
    IF v_caller_role NOT IN ('admin', 'class_teacher') THEN
        RAISE EXCEPTION 'Unauthorized: Only active administrators or class teachers can transfer students.';
    END IF;

    -- Verify target classroom exists, is active, and belongs to caller's authorized college
    SELECT * INTO v_target_class
    FROM public.classrooms
    WHERE id = p_target_classroom_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target classroom does not exist.';
    END IF;

    IF v_target_class.status <> 'active' THEN
        RAISE EXCEPTION 'Target classroom is not active.';
    END IF;

    IF NOT public.is_authorized_for_college(v_target_class.college_id) THEN
        RAISE EXCEPTION 'Access denied. Target classroom belongs to another college tenant.';
    END IF;

    -- If caller is a class teacher, verify they are assigned to the student's
    -- current/source classroom (not the target classroom).
    IF v_caller_role = 'class_teacher' THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.student_enrollments AS se
            WHERE se.student_id = p_student_id
              AND public.is_class_teacher_of(se.classroom_id)
        ) THEN
            RAISE EXCEPTION 'Unauthorized: Class teachers can only transfer students currently enrolled in their assigned classroom.';
        END IF;
    END IF;

    -- Verify target student profile is an active student in the same college tenant
    SELECT * INTO v_student_profile
    FROM public.profiles
    WHERE id = p_student_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Student profile not found.';
    END IF;

    IF v_student_profile.role <> 'student' THEN
        RAISE EXCEPTION 'Only accounts with the student role can be transferred between classrooms.';
    END IF;

    IF v_student_profile.status <> 'active' THEN
        RAISE EXCEPTION 'Cannot transfer an inactive or suspended student account.';
    END IF;

    IF v_student_profile.college IS DISTINCT FROM v_target_class.college_id THEN
        RAISE EXCEPTION 'Access denied. Student belongs to a different college tenant.';
    END IF;

    -- Remove previous classroom enrollments for this student and enroll in target classroom
    DELETE FROM public.student_enrollments
    WHERE student_id = p_student_id
      AND classroom_id <> p_target_classroom_id;

    INSERT INTO public.student_enrollments (classroom_id, student_id)
    VALUES (p_target_classroom_id, p_student_id)
    ON CONFLICT (classroom_id, student_id)
    DO UPDATE SET enrolled_at = now();

    -- Safely parse semester text to integer and sync student profile
    v_target_semester := NULLIF(regexp_replace(COALESCE(v_target_class.semester, ''), '[^0-9]', '', 'g'), '')::integer;

    UPDATE public.profiles
    SET semester = COALESCE(v_target_semester, semester),
        section = v_target_class.section,
        updated_at = now()
    WHERE id = p_student_id;

    RETURN jsonb_build_object(
        'success', true,
        'student_id', p_student_id,
        'new_classroom_id', p_target_classroom_id,
        'new_semester', COALESCE(v_target_semester, v_student_profile.semester),
        'new_section', v_target_class.section
    );
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_student_classroom(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transfer_student_classroom(uuid, uuid) TO authenticated;

COMMIT;
