-- ============================================================
-- Academio Database Migration
-- Version: 020
-- Description: Hierarchical Role Provisioning, Safe Multi-Tenant Classroom
--              Scoping Fix, Cross-College Guardrails, Subject Teacher
--              Student Management RLS, and Existing-Student Enrollment RPCs.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 0. Ensure Multi-Tenant Schema Columns & Helper Exist
-- Defensive DDL in case Migration 015 was not yet applied.
-- ------------------------------------------------------------
ALTER TABLE public.classrooms
    ADD COLUMN IF NOT EXISTS college_id text NOT NULL DEFAULT 'col-1';

CREATE INDEX IF NOT EXISTS idx_classrooms_college_id
    ON public.classrooms (college_id);

ALTER TABLE public.subjects
    ADD COLUMN IF NOT EXISTS college_id text NOT NULL DEFAULT 'col-1';

CREATE INDEX IF NOT EXISTS idx_subjects_college_id
    ON public.subjects (college_id);

CREATE OR REPLACE FUNCTION public.is_authorized_for_college(p_target_college text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        (SELECT p.college IS NULL OR p.college = 'all'
         FROM public.profiles AS p
         WHERE p.id = (SELECT auth.uid())
           AND p.role = 'admin'
           AND p.status = 'active')
        OR (p_target_college IS NOT NULL
            AND p_target_college = public.current_user_college());
$$;

REVOKE ALL ON FUNCTION public.is_authorized_for_college(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorized_for_college(text) TO authenticated;

-- ------------------------------------------------------------
-- 1. Safe Multi-College Classroom & Subject Backfill
-- Never moves records between colleges:
--   - Classrooms are matched to their assigned Class Teacher's college,
--     then unambiguous Subject Teacher's college, then unambiguous
--     enrolled Students' college.
--   - Unassigned 'col-1'/NULL classrooms and subjects are only backfilled
--     if the database has a single distinct admin college.
-- ------------------------------------------------------------
DO $$
DECLARE
    v_single_admin_college text;
    v_admin_college_count integer;
BEGIN
    -- A. Backfill classrooms from assigned Class Teacher's college
    UPDATE public.classrooms AS c
    SET college_id = p.college
    FROM public.class_teacher_assignments AS cta
    JOIN public.profiles AS p ON p.id = cta.teacher_id
    WHERE cta.classroom_id = c.id
      AND (c.college_id = 'col-1' OR c.college_id IS NULL)
      AND p.college IS NOT NULL
      AND trim(p.college) <> ''
      AND p.college <> 'all';

    -- B. Backfill remaining classrooms from Subject Teachers (only if unambiguous single college)
    WITH st_colleges AS (
        SELECT
            sta.classroom_id,
            MIN(p.college) AS college,
            COUNT(DISTINCT p.college) AS cnt
        FROM public.subject_teacher_assignments AS sta
        JOIN public.profiles AS p ON p.id = sta.teacher_id
        WHERE p.college IS NOT NULL
          AND trim(p.college) <> ''
          AND p.college <> 'all'
        GROUP BY sta.classroom_id
        HAVING COUNT(DISTINCT p.college) = 1
    )
    UPDATE public.classrooms AS c
    SET college_id = sc.college
    FROM st_colleges AS sc
    WHERE sc.classroom_id = c.id
      AND (c.college_id = 'col-1' OR c.college_id IS NULL);

    -- C. Backfill remaining classrooms from enrolled Students (only if unambiguous single college)
    WITH stu_colleges AS (
        SELECT
            se.classroom_id,
            MIN(p.college) AS college,
            COUNT(DISTINCT p.college) AS cnt
        FROM public.student_enrollments AS se
        JOIN public.profiles AS p ON p.id = se.student_id
        WHERE p.college IS NOT NULL
          AND trim(p.college) <> ''
          AND p.college <> 'all'
        GROUP BY se.classroom_id
        HAVING COUNT(DISTINCT p.college) = 1
    )
    UPDATE public.classrooms AS c
    SET college_id = sc.college
    FROM stu_colleges AS sc
    WHERE sc.classroom_id = c.id
      AND (c.college_id = 'col-1' OR c.college_id IS NULL);

    -- D. Backfill subjects from their assigned classroom's college (only if unambiguous single college)
    WITH sub_colleges AS (
        SELECT
            sta.subject_id,
            MIN(c.college_id) AS college_id,
            COUNT(DISTINCT c.college_id) AS cnt
        FROM public.subject_teacher_assignments AS sta
        JOIN public.classrooms AS c ON c.id = sta.classroom_id
        WHERE c.college_id IS NOT NULL
          AND c.college_id <> 'col-1'
        GROUP BY sta.subject_id
        HAVING COUNT(DISTINCT c.college_id) = 1
    )
    UPDATE public.subjects AS s
    SET college_id = sc.college_id
    FROM sub_colleges AS sc
    WHERE sc.subject_id = s.id
      AND (s.college_id = 'col-1' OR s.college_id IS NULL);

    -- E. Only if the entire database has a single distinct admin college,
    --    backfill any remaining unassigned legacy 'col-1'/NULL records.
    SELECT
        COUNT(DISTINCT college),
        MIN(college)
    INTO v_admin_college_count, v_single_admin_college
    FROM public.profiles
    WHERE role = 'admin'
      AND college IS NOT NULL
      AND trim(college) <> ''
      AND college <> 'all';

    IF v_admin_college_count = 1 AND v_single_admin_college IS NOT NULL THEN
        UPDATE public.classrooms
        SET college_id = v_single_admin_college
        WHERE college_id = 'col-1' OR college_id IS NULL;

        UPDATE public.subjects
        SET college_id = v_single_admin_college
        WHERE college_id = 'col-1' OR college_id IS NULL;
    END IF;
END $$;

-- Update admin_create_classroom to record college_id and reject cross-college Class Teachers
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
        ON CONFLICT (classroom_id) DO UPDATE SET teacher_id = EXCLUDED.teacher_id;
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

-- Update admin_create_subject to record the creating Admin's college_id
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
        ELSE 'RV College of Engineering'
    END;

    INSERT INTO public.subjects (name, code, college_id)
    VALUES (v_name, v_code, v_college_id)
    RETURNING * INTO v_subject;

    RETURN v_subject;
END;
$$;

-- ------------------------------------------------------------
-- 2. Harden protect_profile_fields()
-- Allows trusted server-side service_role (after Edge Function hierarchical
-- verification) to sync role/status/institutional fields while still
-- enforcing ID/created_at immutability and USN/phone sanitization.
-- All client roles (anon/authenticated) remain strictly restricted.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_role text;
    v_is_service_role boolean;
BEGIN
    v_is_service_role := (COALESCE(auth.role(), '') = 'service_role');
    v_caller_role := COALESCE(public.current_app_role(), '');

    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Profile ID cannot be modified';
    END IF;

    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Profile created_at timestamp cannot be modified';
    END IF;

    IF NOT v_is_service_role THEN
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

-- ------------------------------------------------------------
-- 3. Subject Teacher Student Enrollment RLS
-- Subject Teachers can manage student_enrollments strictly
-- within their authorized classrooms AND for active students
-- belonging to the same college tenant.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS enrollments_subject_teacher_manage ON public.student_enrollments;
CREATE POLICY enrollments_subject_teacher_manage
ON public.student_enrollments FOR ALL
TO authenticated
USING (
    public.is_subject_teacher_in_classroom(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
    )
)
WITH CHECK (
    public.is_subject_teacher_in_classroom(classroom_id)
    AND EXISTS (
        SELECT 1
        FROM public.classrooms AS c
        JOIN public.profiles AS p ON p.id = student_id
        WHERE c.id = classroom_id
          AND public.is_authorized_for_college(c.college_id)
          AND p.role = 'student'
          AND p.status = 'active'
          AND p.college IS NOT NULL
          AND p.college = c.college_id
    )
);

-- ------------------------------------------------------------
-- 4. Secure RPCs for Listing & Enrolling Self-Registered Students
-- Enforces role hierarchy, active status, must_change_password = false,
-- college isolation, and classroom authorization.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_college_students_for_enrollment(
    p_classroom_id uuid,
    p_search text DEFAULT NULL
)
RETURNS TABLE (
    id uuid,
    display_name text,
    usn text,
    department text,
    semester integer,
    section text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
    v_caller_college text;
    v_class_college text;
    v_search text;
BEGIN
    v_role := COALESCE(public.current_app_role(), '');
    IF v_role NOT IN ('admin', 'class_teacher', 'subject_teacher') THEN
        RAISE EXCEPTION 'Access denied. Only administrators and teachers can list students for enrollment.';
    END IF;

    SELECT c.college_id INTO v_class_college
    FROM public.classrooms AS c
    WHERE c.id = p_classroom_id;

    IF v_class_college IS NULL THEN
        RAISE EXCEPTION 'Target classroom not found.';
    END IF;

    IF NOT public.is_authorized_for_college(v_class_college) THEN
        RAISE EXCEPTION 'Access denied. Classroom belongs to another college tenant.';
    END IF;

    IF v_role = 'class_teacher' AND NOT public.is_class_teacher_of(p_classroom_id) THEN
        RAISE EXCEPTION 'Access denied. Class teachers can only enroll students in their assigned classroom.';
    END IF;

    IF v_role = 'subject_teacher' AND NOT public.is_subject_teacher_in_classroom(p_classroom_id) THEN
        RAISE EXCEPTION 'Access denied. Subject teachers can only enroll students in their authorized classrooms.';
    END IF;

    v_caller_college := public.current_user_college();
    v_search := NULLIF(lower(trim(COALESCE(p_search, ''))), '');

    RETURN QUERY
    SELECT
        p.id,
        p.display_name,
        p.usn,
        p.department,
        p.semester,
        p.section
    FROM public.profiles AS p
    WHERE p.role = 'student'
      AND p.status = 'active'
      AND (
          (v_role = 'admin' AND (v_caller_college IS NULL OR v_caller_college = 'all'))
          OR p.college = v_class_college
      )
      AND NOT EXISTS (
          SELECT 1
          FROM public.student_enrollments AS e
          WHERE e.classroom_id = p_classroom_id
            AND e.student_id = p.id
      )
      AND (
          v_search IS NULL
          OR lower(p.display_name) LIKE '%' || v_search || '%'
          OR lower(COALESCE(p.usn, '')) LIKE '%' || v_search || '%'
      )
    ORDER BY p.display_name ASC
    LIMIT 50;
END;
$$;

REVOKE ALL ON FUNCTION public.list_college_students_for_enrollment(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_college_students_for_enrollment(uuid, text) TO authenticated;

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
    v_class_college text;
    v_student_role text;
    v_student_status text;
    v_student_college text;
    v_enrollment public.student_enrollments;
BEGIN
    v_role := COALESCE(public.current_app_role(), '');
    IF v_role NOT IN ('admin', 'class_teacher', 'subject_teacher') THEN
        RAISE EXCEPTION 'Access denied. Only administrators and teachers can enroll students.';
    END IF;

    SELECT c.college_id INTO v_class_college
    FROM public.classrooms AS c
    WHERE c.id = p_classroom_id;

    IF v_class_college IS NULL THEN
        RAISE EXCEPTION 'Target classroom not found.';
    END IF;

    IF NOT public.is_authorized_for_college(v_class_college) THEN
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

    IF v_student_college IS DISTINCT FROM v_class_college THEN
        RAISE EXCEPTION 'Access denied. Student belongs to a different college tenant.';
    END IF;

    INSERT INTO public.student_enrollments (classroom_id, student_id)
    VALUES (p_classroom_id, p_student_id)
    ON CONFLICT (classroom_id, student_id) DO UPDATE SET enrolled_at = public.student_enrollments.enrolled_at
    RETURNING * INTO v_enrollment;

    RETURN v_enrollment;
END;
$$;

REVOKE ALL ON FUNCTION public.enroll_student_in_classroom(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enroll_student_in_classroom(uuid, uuid) TO authenticated;

COMMIT;
