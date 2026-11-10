-- ============================================================
-- Academio Database Migration
-- Version: 009
-- Description: Institutional Academic Configuration, Account Status Tracking,
--              Suspended Account RLS Hardening, and Secure Administrator RPCs
--              for Classrooms, Subjects, Assignments, and Profile Updates.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Profiles: Account Status Tracking
-- Permitted values: 'active', 'suspended', 'inactive'.
-- Defaults to 'active'.
-- ------------------------------------------------------------

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
CHECK (status IN ('active', 'suspended', 'inactive'));

CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);

-- ------------------------------------------------------------
-- 2. Academic Configuration Singleton Table
-- Stores institutional parameters, attendance cutoffs, and evaluation rules.
-- Singleton enforced by PRIMARY KEY (id) CHECK (id = 1).
-- Read access: Authenticated active users.
-- Write access: Strictly administrators.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.academic_config (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    min_attendance_percent numeric(5,2) NOT NULL DEFAULT 75.00 CHECK (min_attendance_percent >= 0 AND min_attendance_percent <= 100),
    attendance_warning_percent numeric(5,2) NOT NULL DEFAULT 80.00 CHECK (attendance_warning_percent >= 0 AND attendance_warning_percent <= 100),
    attendance_critical_percent numeric(5,2) NOT NULL DEFAULT 65.00 CHECK (attendance_critical_percent >= 0 AND attendance_critical_percent <= 100),
    ia_warning_threshold_percent numeric(5,2) NOT NULL DEFAULT 40.00 CHECK (ia_warning_threshold_percent >= 0 AND ia_warning_threshold_percent <= 100),
    academic_year text NOT NULL DEFAULT '2025-26',
    semester_type text NOT NULL DEFAULT 'Odd' CHECK (semester_type IN ('Odd', 'Even')),
    alert_evaluation_frequency text NOT NULL DEFAULT 'Daily' CHECK (alert_evaluation_frequency IN ('Daily', 'Weekly', 'Realtime')),
    auto_notify_mentors boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed singleton initial row if not already present
INSERT INTO public.academic_config (
    id,
    min_attendance_percent,
    attendance_warning_percent,
    attendance_critical_percent,
    ia_warning_threshold_percent,
    academic_year,
    semester_type,
    alert_evaluation_frequency,
    auto_notify_mentors
) VALUES (
    1,
    75.00,
    80.00,
    65.00,
    40.00,
    '2025-26',
    'Odd',
    'Daily',
    true
) ON CONFLICT (id) DO NOTHING;

-- Enable Row Level Security
ALTER TABLE public.academic_config ENABLE ROW LEVEL SECURITY;

-- Read policy: Authenticated active users can inspect academic parameters
DROP POLICY IF EXISTS academic_config_select_authenticated ON public.academic_config;
CREATE POLICY academic_config_select_authenticated
ON public.academic_config FOR SELECT
TO authenticated
USING (public.current_app_role() IS NOT NULL);

-- Insert policy: Administrator-only
DROP POLICY IF EXISTS academic_config_admin_insert ON public.academic_config;
CREATE POLICY academic_config_admin_insert
ON public.academic_config FOR INSERT
TO authenticated
WITH CHECK (public.current_app_role() = 'admin');

-- Update policy: Administrator-only
DROP POLICY IF EXISTS academic_config_admin_update ON public.academic_config;
CREATE POLICY academic_config_admin_update
ON public.academic_config FOR UPDATE
TO authenticated
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

-- ------------------------------------------------------------
-- 3. Hardened Security Definer Helper Functions
-- Suspended and inactive users MUST be blocked from all protected operations.
-- A suspended user's role resolves to NULL, automatically invalidating
-- role-guarded RLS policies (attendance, marks, join requests, audit logs).
-- ------------------------------------------------------------

-- 3A. current_app_role(): Returns NULL for suspended or inactive accounts
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.role
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.status = 'active'
$$;

-- 3B. is_class_teacher_of(): Blocks suspended class teachers
CREATE OR REPLACE FUNCTION public.is_class_teacher_of(p_classroom_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.class_teacher_assignments AS a
        JOIN public.profiles AS p ON p.id = a.teacher_id
        WHERE a.classroom_id = p_classroom_id
          AND a.teacher_id = (SELECT auth.uid())
          AND p.status = 'active'
    )
$$;

-- 3C. is_subject_teacher_of(): Blocks suspended subject teachers
CREATE OR REPLACE FUNCTION public.is_subject_teacher_of(
    p_classroom_id uuid,
    p_subject_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.subject_teacher_assignments AS a
        JOIN public.profiles AS p ON p.id = a.teacher_id
        WHERE a.classroom_id = p_classroom_id
          AND a.subject_id = p_subject_id
          AND a.teacher_id = (SELECT auth.uid())
          AND p.status = 'active'
    )
$$;

-- 3D. is_subject_teacher_in_classroom(): Blocks suspended subject teachers
CREATE OR REPLACE FUNCTION public.is_subject_teacher_in_classroom(p_classroom_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.subject_teacher_assignments AS a
        JOIN public.profiles AS p ON p.id = a.teacher_id
        WHERE a.classroom_id = p_classroom_id
          AND a.teacher_id = (SELECT auth.uid())
          AND p.status = 'active'
    )
$$;

-- 3E. is_student_enrolled(): Blocks suspended students from enrolled scope
CREATE OR REPLACE FUNCTION public.is_student_enrolled(
    p_classroom_id uuid,
    p_student_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.student_enrollments AS e
        JOIN public.profiles AS p ON p.id = e.student_id
        WHERE e.classroom_id = p_classroom_id
          AND e.student_id = COALESCE(p_student_id, (SELECT auth.uid()))
          AND p.status = 'active'
    )
$$;

-- 3F. can_view_profile(): Self-inspection preserved; teachers only inspect active rosters
CREATE OR REPLACE FUNCTION public.can_view_profile(p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        -- A user can always view their own profile (essential to detect suspended state)
        p_profile_id = (SELECT auth.uid())
        -- Active Admins can view all profiles (including suspended accounts for administrative oversight)
        OR public.current_app_role() = 'admin'
        -- Active Class Teachers can view profiles of active students enrolled in their assigned classrooms
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.class_teacher_assignments AS cta
              ON cta.classroom_id = e.classroom_id
            JOIN public.profiles AS tp
              ON tp.id = cta.teacher_id
            JOIN public.profiles AS sp
              ON sp.id = e.student_id
            WHERE e.student_id = p_profile_id
              AND cta.teacher_id = (SELECT auth.uid())
              AND tp.status = 'active'
              AND sp.status = 'active'
        )
        -- Active Subject Teachers can view profiles of active students enrolled in classrooms they teach
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.subject_teacher_assignments AS sta
              ON sta.classroom_id = e.classroom_id
            JOIN public.profiles AS tp
              ON tp.id = sta.teacher_id
            JOIN public.profiles AS sp
              ON sp.id = e.student_id
            WHERE e.student_id = p_profile_id
              AND sta.teacher_id = (SELECT auth.uid())
              AND tp.status = 'active'
              AND sp.status = 'active'
        )
        -- Active Class Teachers can view profiles of active students with join requests in their assigned classrooms
        OR EXISTS (
            SELECT 1
            FROM public.join_requests AS jr
            JOIN public.class_teacher_assignments AS cta
              ON cta.classroom_id = jr.classroom_id
            JOIN public.profiles AS tp
              ON tp.id = cta.teacher_id
            JOIN public.profiles AS sp
              ON sp.id = jr.student_id
            WHERE jr.student_id = p_profile_id
              AND cta.teacher_id = (SELECT auth.uid())
              AND tp.status = 'active'
              AND sp.status = 'active'
        )
        -- Only authenticated active faculty or admin callers can view active faculty/admin profiles
        OR (
            public.current_app_role() IN ('admin', 'class_teacher', 'subject_teacher')
            AND EXISTS (
                SELECT 1
                FROM public.profiles AS p
                WHERE p.id = p_profile_id
                  AND p.role IN ('admin', 'class_teacher', 'subject_teacher')
                  AND p.status = 'active'
            )
        );
$$;

-- ------------------------------------------------------------
-- 4. Suspended Account RLS Policy Hardening
-- Tightens existing baseline policies so suspended/inactive users
-- cannot access protected application catalogs, assignments, enrollments,
-- or disputes.
-- ------------------------------------------------------------

-- 4A. Classrooms: Require active account to view active classroom details
DROP POLICY IF EXISTS classrooms_read_active ON public.classrooms;
CREATE POLICY classrooms_read_active
ON public.classrooms FOR SELECT
TO authenticated
USING (
    public.current_app_role() IS NOT NULL
    AND (
        status = 'active'
        OR public.current_app_role() = 'admin'
        OR public.is_class_teacher_of(id)
    )
);

-- 4B. Subjects: Require active account to view subjects catalog
DROP POLICY IF EXISTS subjects_authenticated_read ON public.subjects;
CREATE POLICY subjects_authenticated_read
ON public.subjects FOR SELECT
TO authenticated
USING (public.current_app_role() IS NOT NULL);

-- 4C. Class Teacher Assignments: Require active class_teacher role
DROP POLICY IF EXISTS class_teacher_assignments_teacher_read ON public.class_teacher_assignments;
CREATE POLICY class_teacher_assignments_teacher_read
ON public.class_teacher_assignments FOR SELECT
TO authenticated
USING (
    teacher_id = (SELECT auth.uid())
    AND public.current_app_role() = 'class_teacher'
);

-- 4D. Subject Teacher Assignments: Require active subject_teacher role or assigned class teacher
DROP POLICY IF EXISTS subject_teacher_assignments_teacher_read ON public.subject_teacher_assignments;
CREATE POLICY subject_teacher_assignments_teacher_read
ON public.subject_teacher_assignments FOR SELECT
TO authenticated
USING (
    (teacher_id = (SELECT auth.uid()) AND public.current_app_role() = 'subject_teacher')
    OR public.is_class_teacher_of(classroom_id)
);

-- 4E. Student Enrollments: Require active student role for reading own enrollments
DROP POLICY IF EXISTS enrollments_student_read ON public.student_enrollments;
CREATE POLICY enrollments_student_read
ON public.student_enrollments FOR SELECT
TO authenticated
USING (
    student_id = (SELECT auth.uid())
    AND public.current_app_role() = 'student'
);

-- 4F. Join Requests: Require active student role for reading own join requests
DROP POLICY IF EXISTS join_requests_student_read ON public.join_requests;
CREATE POLICY join_requests_student_read
ON public.join_requests FOR SELECT
TO authenticated
USING (
    student_id = (SELECT auth.uid())
    AND public.current_app_role() = 'student'
);

-- 4G. Correction Requests: Require active student role for reading own correction requests
DROP POLICY IF EXISTS "correction_requests_student_select" ON public.correction_requests;
CREATE POLICY "correction_requests_student_select"
ON public.correction_requests FOR SELECT
TO authenticated
USING (
    student_id = (SELECT auth.uid())
    AND public.current_app_role() = 'student'
);

-- 4H. Profile Updates: Disallow suspended/inactive accounts at the RLS policy layer
DROP POLICY IF EXISTS profiles_self_or_admin_update ON public.profiles;
CREATE POLICY profiles_self_or_admin_update
ON public.profiles FOR UPDATE
TO authenticated
USING (
    (id = (SELECT auth.uid()) AND public.current_app_role() IS NOT NULL)
    OR public.current_app_role() = 'admin'
)
WITH CHECK (
    (id = (SELECT auth.uid()) AND public.current_app_role() IS NOT NULL)
    OR public.current_app_role() = 'admin'
);

-- ------------------------------------------------------------
-- 5. Profile Trigger Hardening: Status & Suspended Checks
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_role text;
BEGIN
    v_caller_role := COALESCE(public.current_app_role(), '');

    -- 1. Never allow changing the primary key ID
    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Profile ID cannot be modified';
    END IF;

    -- 2. Never allow modifying the created_at audit timestamp
    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Profile created_at timestamp cannot be modified';
    END IF;

    -- 3. Only administrators can change roles
    IF NEW.role IS DISTINCT FROM OLD.role AND v_caller_role <> 'admin' THEN
        RAISE EXCEPTION 'Only an administrator can change account roles';
    END IF;

    -- 4. Only administrators can change account status
    IF NEW.status IS DISTINCT FROM OLD.status AND v_caller_role <> 'admin' THEN
        RAISE EXCEPTION 'Only an administrator can change account status';
    END IF;

    -- 5. Non-administrator restrictions (students & non-admins)
    IF v_caller_role <> 'admin' THEN
        -- Suspended/inactive account cannot update profile
        IF OLD.status <> 'active' THEN
            RAISE EXCEPTION 'Suspended or inactive accounts cannot update profile data';
        END IF;

        -- A) USN Immutability: A student can assign USN ONLY if not previously assigned
        IF NEW.usn IS DISTINCT FROM OLD.usn THEN
            IF OLD.usn IS NOT NULL AND trim(OLD.usn) <> '' THEN
                RAISE EXCEPTION 'USN is permanently registered and can only be updated by an administrator';
            END IF;
        END IF;

        -- B) Institutional Fields: College, Department, Semester, Section are strictly admin-managed
        IF NEW.college IS DISTINCT FROM OLD.college
           OR NEW.department IS DISTINCT FROM OLD.department
           OR NEW.semester IS DISTINCT FROM OLD.semester
           OR NEW.section IS DISTINCT FROM OLD.section THEN
            RAISE EXCEPTION 'Institutional fields (college, department, semester, section) can only be managed by an administrator';
        END IF;
    END IF;

    -- 6. Data sanitization & normalization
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

    IF NEW.section IS NOT NULL THEN
        NEW.section := upper(trim(NEW.section));
        IF NEW.section = '' THEN
            NEW.section := NULL;
        END IF;
    END IF;

    IF NEW.college IS NOT NULL THEN
        NEW.college := trim(NEW.college);
        IF NEW.college = '' THEN
            NEW.college := NULL;
        END IF;
    END IF;

    IF NEW.department IS NOT NULL THEN
        NEW.department := trim(NEW.department);
        IF NEW.department = '' THEN
            NEW.department := NULL;
        END IF;
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 6. Secure Admin RPC: User Status Management
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_toggle_user_status(
    p_target_user_id uuid,
    p_new_status text
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_updated_profile public.profiles;
    v_clean_status text;
BEGIN
    -- 1. Security Check: Only administrators can execute this function
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can change account status.';
    END IF;

    -- 2. Input validation
    v_clean_status := lower(trim(p_new_status));
    IF v_clean_status NOT IN ('active', 'suspended', 'inactive') THEN
        RAISE EXCEPTION 'Invalid status: %. Must be active, suspended, or inactive.', p_new_status;
    END IF;

    -- 3. Prevent administrator self-lockout
    IF p_target_user_id = (SELECT auth.uid()) THEN
        RAISE EXCEPTION 'Administrators cannot change their own account status.';
    END IF;

    -- 4. Perform update
    UPDATE public.profiles
    SET
        status = v_clean_status,
        updated_at = now()
    WHERE id = p_target_user_id
    RETURNING * INTO v_updated_profile;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile with ID % not found', p_target_user_id;
    END IF;

    RETURN v_updated_profile;
END;
$$;

-- ------------------------------------------------------------
-- 7. Secure Admin RPC: Classroom Creation
-- Generates secure join_code via PostgreSQL core gen_random_uuid();
-- dynamically inherits active academic_year from academic_config;
-- verifies class teacher role.
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS public.admin_create_classroom(text, text, text, text, text, uuid);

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
    v_target_role text;
    v_target_status text;
    v_attempts integer := 0;
BEGIN
    -- 1. Caller verification: Strictly administrator
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can create classrooms.';
    END IF;

    -- 2. Input validation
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

    -- Inherit configured academic year if not explicitly provided
    v_academic_year := COALESCE(
        NULLIF(trim(p_academic_year), ''),
        (SELECT academic_year FROM public.academic_config WHERE id = 1),
        '2025-26'
    );

    -- 3. Join Code validation / generation using core gen_random_uuid() (safe under search_path = '')
    IF p_join_code IS NOT NULL AND trim(p_join_code) <> '' THEN
        v_join_code := upper(trim(p_join_code));
        IF length(v_join_code) < 4 OR length(v_join_code) > 16 OR v_join_code !~ '^[0-9A-Z]{4,16}$' THEN
            RAISE EXCEPTION 'Join code must be 4 to 16 alphanumeric characters.';
        END IF;
        IF EXISTS (SELECT 1 FROM public.classrooms WHERE join_code = v_join_code) THEN
            RAISE EXCEPTION 'Join code % is already in use by another classroom.', v_join_code;
        END IF;
    ELSE
        LOOP
            v_join_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
            EXIT WHEN NOT EXISTS (SELECT 1 FROM public.classrooms WHERE join_code = v_join_code);
            v_attempts := v_attempts + 1;
            IF v_attempts > 10 THEN
                RAISE EXCEPTION 'Failed to generate unique join code. Please provide one explicitly.';
            END IF;
        END LOOP;
    END IF;

    -- 4. Validate class teacher if supplied
    IF p_class_teacher_id IS NOT NULL THEN
        SELECT role, status INTO v_target_role, v_target_status
        FROM public.profiles
        WHERE id = p_class_teacher_id;

        IF v_target_role IS NULL THEN
            RAISE EXCEPTION 'Teacher profile with ID % does not exist.', p_class_teacher_id;
        END IF;

        IF v_target_status <> 'active' THEN
            RAISE EXCEPTION 'Cannot assign suspended or inactive teacher (ID: %).', p_class_teacher_id;
        END IF;

        IF v_target_role NOT IN ('class_teacher', 'admin') THEN
            RAISE EXCEPTION 'Assigned user must have the class_teacher role (current role: %).', v_target_role;
        END IF;
    END IF;

    -- 5. Insert classroom
    INSERT INTO public.classrooms (
        name,
        semester,
        section,
        academic_year,
        join_code,
        status
    ) VALUES (
        v_name,
        v_semester,
        v_section,
        v_academic_year,
        v_join_code,
        'active'
    ) RETURNING id INTO v_classroom_id;

    -- 6. Assign class teacher if supplied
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
        'status', 'active',
        'class_teacher_id', p_class_teacher_id
    );
END;
$$;

-- ------------------------------------------------------------
-- 8. Secure Admin RPC: Subject Creation
-- Enforces format and uniqueness.
-- ------------------------------------------------------------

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
    v_subject public.subjects;
BEGIN
    -- 1. Caller verification
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can create subjects.';
    END IF;

    -- 2. Input validation
    v_name := trim(COALESCE(p_name, ''));
    IF v_name = '' THEN
        RAISE EXCEPTION 'Subject name cannot be blank.';
    END IF;

    v_code := upper(trim(COALESCE(p_code, '')));
    IF v_code = '' THEN
        RAISE EXCEPTION 'Subject code cannot be blank.';
    END IF;

    IF v_code !~ '^[0-9A-Z\-]{2,20}$' THEN
        RAISE EXCEPTION 'Invalid subject code format: %. Must be 2-20 uppercase alphanumeric characters or hyphens.', v_code;
    END IF;

    IF EXISTS (SELECT 1 FROM public.subjects WHERE upper(trim(code)) = v_code) THEN
        RAISE EXCEPTION 'Subject code % already exists.', v_code;
    END IF;

    -- 3. Insert subject
    INSERT INTO public.subjects (name, code)
    VALUES (v_name, v_code)
    RETURNING * INTO v_subject;

    RETURN v_subject;
END;
$$;

-- ------------------------------------------------------------
-- 9. Secure Admin RPC: Subject Teacher Allotment & Removal
-- Locks classroom row, replaces existing teacher for classroom-subject pair
-- ensuring strictly 1:1 mapping, and validates active subject_teacher role.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_assign_subject_teacher(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_teacher_id uuid
)
RETURNS public.subject_teacher_assignments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_assignment public.subject_teacher_assignments;
    v_teacher_role text;
    v_teacher_status text;
BEGIN
    -- 1. Caller verification
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can assign subject teachers.';
    END IF;

    -- 2. Lock classroom row to serialize concurrent subject assignments
    PERFORM 1 FROM public.classrooms
    WHERE id = p_classroom_id AND status = 'active'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active classroom with ID % not found.', p_classroom_id;
    END IF;

    -- 3. Validate subject
    IF NOT EXISTS (
        SELECT 1 FROM public.subjects
        WHERE id = p_subject_id
    ) THEN
        RAISE EXCEPTION 'Subject with ID % not found.', p_subject_id;
    END IF;

    -- 4. Validate teacher profile
    SELECT role, status INTO v_teacher_role, v_teacher_status
    FROM public.profiles
    WHERE id = p_teacher_id;

    IF v_teacher_role IS NULL THEN
        RAISE EXCEPTION 'Teacher profile with ID % not found.', p_teacher_id;
    END IF;

    IF v_teacher_status <> 'active' THEN
        RAISE EXCEPTION 'Cannot assign suspended or inactive teacher (ID: %).', p_teacher_id;
    END IF;

    IF v_teacher_role <> 'subject_teacher' THEN
        RAISE EXCEPTION 'Assigned user must have the subject_teacher role (current role: %).', v_teacher_role;
    END IF;

    -- 5. Enforce 1:1 teacher per classroom-subject pair:
    -- Remove any pre-existing teacher assignment for this course in this classroom
    DELETE FROM public.subject_teacher_assignments
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id;

    -- 6. Insert new assignment
    INSERT INTO public.subject_teacher_assignments (
        classroom_id,
        subject_id,
        teacher_id,
        assigned_at
    ) VALUES (
        p_classroom_id,
        p_subject_id,
        p_teacher_id,
        now()
    )
    RETURNING * INTO v_assignment;

    RETURN v_assignment;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_remove_subject_teacher(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_teacher_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- 1. Caller verification
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can remove subject teacher assignments.';
    END IF;

    -- 2. Delete assignment
    DELETE FROM public.subject_teacher_assignments
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND teacher_id = p_teacher_id;

    RETURN FOUND;
END;
$$;

-- ------------------------------------------------------------
-- 10. Enhanced Admin RPC: Profile Updates
-- Adds support for display_name and phone in addition to
-- college, department, semester, section, usn, and role.
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS public.admin_update_profile(uuid, text, text, integer, text, text, text);

CREATE OR REPLACE FUNCTION public.admin_update_profile(
    p_target_user_id uuid,
    p_college text DEFAULT NULL,
    p_department text DEFAULT NULL,
    p_semester integer DEFAULT NULL,
    p_section text DEFAULT NULL,
    p_usn text DEFAULT NULL,
    p_role text DEFAULT NULL,
    p_display_name text DEFAULT NULL,
    p_phone text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_updated_profile public.profiles;
    v_clean_role text;
BEGIN
    -- 1. Security Check: Only administrators can execute this function
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can update institutional profile fields.';
    END IF;

    -- 2. Input Validation
    IF p_display_name IS NOT NULL AND trim(p_display_name) = '' THEN
        RAISE EXCEPTION 'Display name cannot be empty.';
    END IF;

    IF p_semester IS NOT NULL AND (p_semester < 1 OR p_semester > 10) THEN
        RAISE EXCEPTION 'Invalid semester: %. Must be between 1 and 10.', p_semester;
    END IF;

    IF p_phone IS NOT NULL AND trim(p_phone) <> '' THEN
        IF length(trim(p_phone)) < 7 OR length(trim(p_phone)) > 20 THEN
            RAISE EXCEPTION 'Invalid phone format: %. Must be 7 to 20 characters.', p_phone;
        END IF;
    END IF;

    IF p_usn IS NOT NULL AND trim(p_usn) <> '' THEN
        IF upper(trim(p_usn)) !~ '^[0-9A-Z]{3,25}$' THEN
            RAISE EXCEPTION 'Invalid USN format: %. Must be 3 to 25 alphanumeric characters (e.g. 1RV22CS084).', p_usn;
        END IF;
    END IF;

    IF p_role IS NOT NULL AND trim(p_role) <> '' THEN
        v_clean_role := lower(trim(p_role));
        IF v_clean_role NOT IN ('admin', 'class_teacher', 'subject_teacher', 'student') THEN
            RAISE EXCEPTION 'Invalid role: %. Must be admin, class_teacher, subject_teacher, or student.', p_role;
        END IF;
    END IF;

    -- 3. Perform update (COALESCE preserves existing fields when parameters are NULL)
    UPDATE public.profiles
    SET
        display_name = COALESCE(NULLIF(trim(p_display_name), ''), display_name),
        phone = COALESCE(NULLIF(trim(p_phone), ''), phone),
        college = COALESCE(NULLIF(trim(p_college), ''), college),
        department = COALESCE(NULLIF(trim(p_department), ''), department),
        semester = COALESCE(p_semester, semester),
        section = COALESCE(NULLIF(upper(trim(p_section)), ''), section),
        usn = COALESCE(NULLIF(upper(trim(p_usn)), ''), usn),
        role = COALESCE(v_clean_role, role),
        updated_at = now()
    WHERE id = p_target_user_id
    RETURNING * INTO v_updated_profile;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile with ID % not found', p_target_user_id;
    END IF;

    RETURN v_updated_profile;
END;
$$;

-- ------------------------------------------------------------
-- 11. Secure Admin RPC: Academic Configuration Management
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_update_academic_config(
    p_min_attendance_percent numeric DEFAULT NULL,
    p_attendance_warning_percent numeric DEFAULT NULL,
    p_attendance_critical_percent numeric DEFAULT NULL,
    p_ia_warning_threshold_percent numeric DEFAULT NULL,
    p_academic_year text DEFAULT NULL,
    p_semester_type text DEFAULT NULL,
    p_alert_evaluation_frequency text DEFAULT NULL,
    p_auto_notify_mentors boolean DEFAULT NULL
)
RETURNS public.academic_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_config public.academic_config;
    v_clean_semester_type text;
    v_clean_frequency text;
BEGIN
    -- 1. Security Check: Only administrators
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can update academic configurations.';
    END IF;

    -- 2. Input validation
    IF p_min_attendance_percent IS NOT NULL AND (p_min_attendance_percent < 0 OR p_min_attendance_percent > 100) THEN
        RAISE EXCEPTION 'Invalid min_attendance_percent: %. Must be between 0 and 100.', p_min_attendance_percent;
    END IF;

    IF p_attendance_warning_percent IS NOT NULL AND (p_attendance_warning_percent < 0 OR p_attendance_warning_percent > 100) THEN
        RAISE EXCEPTION 'Invalid attendance_warning_percent: %. Must be between 0 and 100.', p_attendance_warning_percent;
    END IF;

    IF p_attendance_critical_percent IS NOT NULL AND (p_attendance_critical_percent < 0 OR p_attendance_critical_percent > 100) THEN
        RAISE EXCEPTION 'Invalid attendance_critical_percent: %. Must be between 0 and 100.', p_attendance_critical_percent;
    END IF;

    IF p_ia_warning_threshold_percent IS NOT NULL AND (p_ia_warning_threshold_percent < 0 OR p_ia_warning_threshold_percent > 100) THEN
        RAISE EXCEPTION 'Invalid ia_warning_threshold_percent: %. Must be between 0 and 100.', p_ia_warning_threshold_percent;
    END IF;

    IF p_semester_type IS NOT NULL THEN
        v_clean_semester_type := trim(p_semester_type);
        IF v_clean_semester_type NOT IN ('Odd', 'Even') THEN
            RAISE EXCEPTION 'Invalid semester_type: %. Must be Odd or Even.', p_semester_type;
        END IF;
    END IF;

    IF p_alert_evaluation_frequency IS NOT NULL THEN
        v_clean_frequency := trim(p_alert_evaluation_frequency);
        IF v_clean_frequency NOT IN ('Daily', 'Weekly', 'Realtime') THEN
            RAISE EXCEPTION 'Invalid alert_evaluation_frequency: %. Must be Daily, Weekly, or Realtime.', p_alert_evaluation_frequency;
        END IF;
    END IF;

    -- 3. Upsert singleton
    INSERT INTO public.academic_config (
        id,
        min_attendance_percent,
        attendance_warning_percent,
        attendance_critical_percent,
        ia_warning_threshold_percent,
        academic_year,
        semester_type,
        alert_evaluation_frequency,
        auto_notify_mentors,
        updated_at
    ) VALUES (
        1,
        COALESCE(p_min_attendance_percent, 75.00),
        COALESCE(p_attendance_warning_percent, 80.00),
        COALESCE(p_attendance_critical_percent, 65.00),
        COALESCE(p_ia_warning_threshold_percent, 40.00),
        COALESCE(NULLIF(trim(p_academic_year), ''), '2025-26'),
        COALESCE(v_clean_semester_type, 'Odd'),
        COALESCE(v_clean_frequency, 'Daily'),
        COALESCE(p_auto_notify_mentors, true),
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        min_attendance_percent = COALESCE(p_min_attendance_percent, public.academic_config.min_attendance_percent),
        attendance_warning_percent = COALESCE(p_attendance_warning_percent, public.academic_config.attendance_warning_percent),
        attendance_critical_percent = COALESCE(p_attendance_critical_percent, public.academic_config.attendance_critical_percent),
        ia_warning_threshold_percent = COALESCE(p_ia_warning_threshold_percent, public.academic_config.ia_warning_threshold_percent),
        academic_year = COALESCE(NULLIF(trim(p_academic_year), ''), public.academic_config.academic_year),
        semester_type = COALESCE(v_clean_semester_type, public.academic_config.semester_type),
        alert_evaluation_frequency = COALESCE(v_clean_frequency, public.academic_config.alert_evaluation_frequency),
        auto_notify_mentors = COALESCE(p_auto_notify_mentors, public.academic_config.auto_notify_mentors),
        updated_at = now()
    RETURNING * INTO v_config;

    RETURN v_config;
END;
$$;

-- ------------------------------------------------------------
-- 12. Permissions and Grants
-- ------------------------------------------------------------

-- 12A. Revoke all function execution from PUBLIC
REVOKE ALL ON FUNCTION public.protect_profile_fields() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_toggle_user_status(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_create_classroom(text, text, text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_create_subject(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_assign_subject_teacher(uuid, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_remove_subject_teacher(uuid, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_update_profile(uuid, text, text, integer, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_update_academic_config(numeric, numeric, numeric, numeric, text, text, text, boolean) FROM PUBLIC;

-- 12B. Grant execution to authenticated role (role checks enforced inside functions)
GRANT EXECUTE ON FUNCTION public.admin_toggle_user_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_classroom(text, text, text, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_subject(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assign_subject_teacher(uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_subject_teacher(uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(uuid, text, text, integer, text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_academic_config(numeric, numeric, numeric, numeric, text, text, text, boolean) TO authenticated;

-- 12C. Table permissions: Revoke PUBLIC/anon access, grant authenticated and service_role
REVOKE ALL ON public.academic_config FROM PUBLIC, anon;
GRANT SELECT ON public.academic_config TO authenticated;
GRANT INSERT, UPDATE ON public.academic_config TO authenticated;
GRANT ALL ON public.academic_config TO service_role;

COMMIT;
