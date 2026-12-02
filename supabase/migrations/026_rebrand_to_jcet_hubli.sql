-- ============================================================
-- Academio Database Migration
-- Version: 026
-- Description: Rebrand institutional references from RV College of
--              Engineering (RVCE) to Jain College of Engineering and
--              Technology, Hubli (JCET) without modifying college IDs,
--              tenant relationships, user roles, or RLS policies.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- 0. Allow direct postgres/supabase_admin SQL migrations (never PostgREST authenticator)
--    to update institutional profile fields without weakening API/client protections.
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_role text;
    v_is_service_role boolean;
    v_is_db_admin boolean;
BEGIN
    v_is_service_role := (COALESCE(auth.role(), '') = 'service_role');
    v_is_db_admin := (session_user IN ('postgres', 'supabase_admin') AND auth.uid() IS NULL);
    v_caller_role := COALESCE(public.current_app_role(), '');

    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Profile ID cannot be modified';
    END IF;

    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Profile created_at timestamp cannot be modified';
    END IF;

    IF NOT v_is_service_role AND NOT v_is_db_admin THEN
        IF NEW.role IS DISTINCT FROM OLD.role AND v_caller_role <> 'admin' THEN
            RAISE EXCEPTION 'Only an administrator can change account roles';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status AND v_caller_role <> 'admin' THEN
            RAISE EXCEPTION 'Only an administrator can change account status';
        END IF;

        IF v_caller_role <> 'admin' THEN
            IF OLD.status <> 'active' THEN
                RAISE EXCEPTION 'Suspended or inactive accounts cannot update profile data';
            END IF;

            IF NEW.usn IS DISTINCT FROM OLD.usn THEN
                IF OLD.usn IS NOT NULL AND trim(OLD.usn) <> '' THEN
                    RAISE EXCEPTION 'USN is permanently registered and can only be updated by an administrator';
                END IF;
            END IF;

            IF NEW.college IS DISTINCT FROM OLD.college
               OR NEW.department IS DISTINCT FROM OLD.department
               OR NEW.semester IS DISTINCT FROM OLD.semester
               OR NEW.section IS DISTINCT FROM OLD.section THEN
                RAISE EXCEPTION 'Institutional fields (college, department, semester, section) can only be managed by an administrator';
            END IF;
        END IF;
    END IF;

    IF NEW.usn IS NOT NULL THEN
        NEW.usn := upper(trim(NEW.usn));
        IF NEW.usn = '' THEN
            NEW.usn := NULL;
        ELSIF NEW.usn !~ '^[0-9A-Z]{3,25}$' THEN
            RAISE EXCEPTION 'Invalid USN format: %. Must be 3 to 25 alphanumeric characters (e.g. 1RV22CS084).', NEW.usn;
        END IF;
    END IF;

    IF NEW.phone IS NOT NULL THEN
        NEW.phone := trim(NEW.phone);
        IF NEW.phone = '' THEN
            NEW.phone := NULL;
        END IF;
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- 1. Update institutional configuration row(s) matching legacy RVCE defaults
--    (guarded in case Migration 016 columns are not yet present)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'academic_config'
          AND column_name = 'college_name'
    ) THEN
        EXECUTE $q$
            UPDATE public.academic_config
            SET
                college_name = 'Jain College of Engineering and Technology, Hubli',
                college_code = 'JCET',
                contact_email = CASE
                    WHEN contact_email = 'principal@rvce.edu.in' THEN 'principal@jcet.edu.in'
                    ELSE contact_email
                END,
                updated_at = now()
            WHERE college_name IN (
                'RV College of Engineering',
                'R.V. College of Engineering (Autonomous)',
                'R.V. College of Engineering (RVCE), Bengaluru'
            )
               OR college_code = 'RVCE'
        $q$;
    END IF;
END $$;

-- 2. Update explicit legacy RVCE college strings in profiles, classrooms,
--    subjects, and timetables without touching other tenants or col-1 IDs
UPDATE public.profiles
SET college = 'Jain College of Engineering and Technology, Hubli',
    updated_at = now()
WHERE college IN (
    'RV College of Engineering',
    'R.V. College of Engineering (Autonomous)',
    'R.V. College of Engineering (RVCE), Bengaluru'
);

UPDATE public.classrooms
SET college_id = 'Jain College of Engineering and Technology, Hubli',
    updated_at = now()
WHERE college_id IN (
    'RV College of Engineering',
    'R.V. College of Engineering (Autonomous)',
    'R.V. College of Engineering (RVCE), Bengaluru'
);

UPDATE public.subjects
SET college_id = 'Jain College of Engineering and Technology, Hubli',
    updated_at = now()
WHERE college_id IN (
    'RV College of Engineering',
    'R.V. College of Engineering (Autonomous)',
    'R.V. College of Engineering (RVCE), Bengaluru'
);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'timetables'
          AND column_name = 'college_id'
    ) THEN
        EXECUTE $q$
            UPDATE public.timetables
            SET college_id = 'Jain College of Engineering and Technology, Hubli',
                updated_at = now()
            WHERE college_id IN (
                'RV College of Engineering',
                'R.V. College of Engineering (Autonomous)',
                'R.V. College of Engineering (RVCE), Bengaluru'
            )
        $q$;
    END IF;
END $$;

-- 3. Update default college fallback in admin_create_classroom and admin_create_subject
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
            v_college_id := COALESCE(NULLIF(trim(v_target_college), ''), 'Jain College of Engineering and Technology, Hubli');
        END IF;
    ELSE
        v_college_id := CASE
            WHEN v_caller_college IS NOT NULL AND v_caller_college <> 'all' THEN v_caller_college
            ELSE 'Jain College of Engineering and Technology, Hubli'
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

CREATE OR REPLACE FUNCTION public.admin_create_subject(
    p_name text,
    p_code text
)
RETURNS public.subjects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_name text;
    v_code text;
    v_caller_college text;
    v_college_id text;
    v_subject public.subjects;
BEGIN
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can create subjects.';
    END IF;

    v_name := trim(COALESCE(p_name, ''));
    v_code := upper(trim(COALESCE(p_code, '')));

    IF v_name = '' OR v_code = '' THEN
        RAISE EXCEPTION 'Subject name and code are required.';
    END IF;

    v_caller_college := NULLIF(trim(public.current_user_college()), '');
    v_college_id := CASE
        WHEN v_caller_college IS NOT NULL AND v_caller_college <> 'all' THEN v_caller_college
        ELSE 'Jain College of Engineering and Technology, Hubli'
    END;

    INSERT INTO public.subjects (name, code, college_id)
    VALUES (v_name, v_code, v_college_id)
    RETURNING * INTO v_subject;

    RETURN v_subject;
END;
$$;

COMMIT;
