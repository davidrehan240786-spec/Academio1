-- ============================================================
-- Academio Database Migration
-- Version: 022
-- Description: Fix ON CONFLICT target in public.admin_create_classroom()
--              to match public.class_teacher_assignments' composite
--              PRIMARY KEY (classroom_id, teacher_id).
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.admin_create_classroom(
    p_name text,
    p_semester text,
    p_section text,
    p_academic_year text DEFAULT NULL,
    p_join_code text DEFAULT NULL,
    p_class_teacher_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_classroom_id uuid;
    v_name text;
    v_semester text;
    v_section text;
    v_academic_year text;
    v_join_code text;
    v_caller_college text;
    v_college_id text;
    v_target_role text;
    v_target_status text;
    v_target_college text;
    v_attempts integer := 0;
BEGIN
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can create classrooms.';
    END IF;

    v_name := trim(COALESCE(p_name, ''));
    IF v_name = '' THEN
        RAISE EXCEPTION 'Classroom name cannot be blank.';
    END IF;

    v_semester := trim(COALESCE(p_semester, ''));
    IF v_semester = '' THEN
        RAISE EXCEPTION 'Semester cannot be blank.';
    END IF;

    v_section := upper(trim(COALESCE(p_section, '')));
    IF v_section = '' THEN
        RAISE EXCEPTION 'Section cannot be blank.';
    END IF;

    v_academic_year := COALESCE(NULLIF(trim(p_academic_year), ''), '2025-26');
    v_caller_college := NULLIF(trim(public.current_user_college()), '');

    IF p_class_teacher_id IS NOT NULL THEN
        SELECT role, status, college INTO v_target_role, v_target_status, v_target_college
        FROM public.profiles
        WHERE id = p_class_teacher_id;

        IF v_target_role IS NULL THEN
            RAISE EXCEPTION 'Assigned class teacher profile not found.';
        END IF;
        IF v_target_role <> 'class_teacher' THEN
            RAISE EXCEPTION 'Selected faculty member does not hold the class_teacher role.';
        END IF;
        IF v_target_status <> 'active' THEN
            RAISE EXCEPTION 'Cannot assign a suspended or inactive class teacher.';
        END IF;

        IF v_caller_college IS NOT NULL AND v_caller_college <> 'all' THEN
            IF v_target_college IS DISTINCT FROM v_caller_college THEN
                RAISE EXCEPTION 'Access denied. Cannot assign a class teacher from another college.';
            END IF;
            v_college_id := v_caller_college;
        ELSE
            v_college_id := COALESCE(NULLIF(trim(v_target_college), ''), 'RV College of Engineering');
        END IF;
    ELSE
        v_college_id := CASE
            WHEN v_caller_college IS NOT NULL AND v_caller_college <> 'all' THEN v_caller_college
            ELSE 'RV College of Engineering'
        END;
    END IF;

    v_join_code := upper(NULLIF(trim(p_join_code), ''));
    IF v_join_code IS NULL THEN
        LOOP
            v_attempts := v_attempts + 1;
            v_join_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
            EXIT WHEN NOT EXISTS (SELECT 1 FROM public.classrooms WHERE join_code = v_join_code) OR v_attempts > 10;
        END LOOP;
    ELSE
        IF EXISTS (SELECT 1 FROM public.classrooms WHERE join_code = v_join_code) THEN
            RAISE EXCEPTION 'Classroom join code % is already in use.', v_join_code;
        END IF;
    END IF;

    INSERT INTO public.classrooms (name, semester, section, academic_year, join_code, college_id, status)
    VALUES (v_name, v_semester, v_section, v_academic_year, v_join_code, v_college_id, 'active')
    RETURNING id INTO v_classroom_id;

    IF p_class_teacher_id IS NOT NULL THEN
        INSERT INTO public.class_teacher_assignments (classroom_id, teacher_id)
        VALUES (v_classroom_id, p_class_teacher_id)
        ON CONFLICT (classroom_id, teacher_id) DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
        'id', v_classroom_id,
        'name', v_name,
        'semester', v_semester,
        'section', v_section,
        'academic_year', v_academic_year,
        'join_code', v_join_code,
        'college_id', v_college_id,
        'status', 'active'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_classroom(text, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_classroom(text, text, text, text, text, uuid) TO authenticated;

COMMIT;
