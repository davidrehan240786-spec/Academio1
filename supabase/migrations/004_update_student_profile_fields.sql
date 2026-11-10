-- ============================================================
-- Academio Database Migration
-- Version: 004
-- Description: Add USN, phone, college, semester, section to public.profiles;
--              enforce profile field integrity and zero privilege escalation;
--              restrict authenticated profile UPDATE permissions to permitted columns;
--              enforce consistent alphanumeric USN validation for students & admins;
--              provide secure admin RPCs for institutional updates and role management;
--              remove hardcoded college defaults; guard against duplicate USN failures.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- 1. Add missing student profile columns to public.profiles defensively (no hardcoded defaults)
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS usn text,
ADD COLUMN IF NOT EXISTS phone text,
ADD COLUMN IF NOT EXISTS college text,
ADD COLUMN IF NOT EXISTS department text,
ADD COLUMN IF NOT EXISTS semester integer,
ADD COLUMN IF NOT EXISTS section text;

-- Defensively ensure any default on college is removed
ALTER TABLE public.profiles ALTER COLUMN college DROP DEFAULT;

-- 2. Add validation constraints with consistent USN alphanumeric pattern
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_profiles_semester;
ALTER TABLE public.profiles ADD CONSTRAINT check_profiles_semester
CHECK (semester IS NULL OR (semester >= 1 AND semester <= 10));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_profiles_phone;
ALTER TABLE public.profiles ADD CONSTRAINT check_profiles_phone
CHECK (phone IS NULL OR length(trim(phone)) BETWEEN 7 AND 20);

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_profiles_usn;
ALTER TABLE public.profiles ADD CONSTRAINT check_profiles_usn
CHECK (usn IS NULL OR (length(trim(usn)) BETWEEN 3 AND 25 AND upper(trim(usn)) ~ '^[0-9A-Z]{3,25}$'));

-- 3. Resolve any pre-existing duplicate USNs before creating the unique index
-- The oldest created profile retains the USN; subsequent duplicates are set to NULL for re-registration
WITH ranked_profiles AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY upper(trim(usn))
               ORDER BY created_at ASC, id ASC
           ) AS rn
    FROM public.profiles
    WHERE usn IS NOT NULL AND trim(usn) <> ''
)
UPDATE public.profiles p
SET usn = NULL
FROM ranked_profiles r
WHERE p.id = r.id AND r.rn > 1;

-- 4. Unique index on USN (case-insensitive, ignoring null/empty)
CREATE UNIQUE INDEX IF NOT EXISTS profiles_usn_unique_idx
ON public.profiles (upper(trim(usn)))
WHERE usn IS NOT NULL AND trim(usn) <> '';

-- Index on USN for fast lookups
CREATE INDEX IF NOT EXISTS idx_profiles_usn
ON public.profiles (usn)
WHERE usn IS NOT NULL;

-- 5. Enhanced trigger function to protect role, id, created_at, verified USN, and institutional fields
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_role text;
BEGIN
    -- Determine the application role of the executing user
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

    -- 4. Non-administrator restrictions (students & non-admins)
    IF v_caller_role <> 'admin' THEN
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

    -- 5. Data sanitization & normalization with consistent USN validation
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

REVOKE ALL ON FUNCTION public.protect_profile_fields() FROM PUBLIC;

-- Drop legacy trigger if exists and recreate with enhanced field protection
DROP TRIGGER IF EXISTS protect_profile_role_before_update ON public.profiles;
DROP TRIGGER IF EXISTS protect_profile_fields_before_update ON public.profiles;

CREATE TRIGGER protect_profile_fields_before_update
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

-- 6. Update handle_new_auth_user: zero privilege escalation on signup
-- Role strictly hardcoded to 'student'; department handling preserved from Migration 002;
-- USN, college, semester, section initialized to NULL.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (
        id,
        display_name,
        role,
        department,
        usn,
        phone,
        college,
        semester,
        section
    )
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(NEW.raw_user_meta_data ->> 'display_name', ''),
            NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
            NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
            'Student'
        ),
        'student',
        NULLIF(trim(NEW.raw_user_meta_data ->> 'department'), ''),
        NULL,  -- USN must be submitted via verified student portal or admin
        NULLIF(trim(NEW.raw_user_meta_data ->> 'phone'), ''),
        NULL,  -- Institutional fields are strictly admin-controlled
        NULL,  -- Semester is strictly admin-controlled
        NULL   -- Section is strictly admin-controlled
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

-- 7. Secure Admin RPCs

-- 7A. Institutional Profile Updates (Admin-only)
CREATE OR REPLACE FUNCTION public.admin_update_profile(
    p_target_user_id uuid,
    p_college text DEFAULT NULL,
    p_department text DEFAULT NULL,
    p_semester integer DEFAULT NULL,
    p_section text DEFAULT NULL,
    p_usn text DEFAULT NULL,
    p_role text DEFAULT NULL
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

    -- 2. Input Validation (consistent alphanumeric USN check)
    IF p_semester IS NOT NULL AND (p_semester < 1 OR p_semester > 10) THEN
        RAISE EXCEPTION 'Invalid semester: %. Must be between 1 and 10.', p_semester;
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

    -- 3. Perform update (COALESCE preserves existing fields when parameters are NULL or empty)
    UPDATE public.profiles
    SET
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

REVOKE ALL ON FUNCTION public.admin_update_profile(uuid, text, text, integer, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(uuid, text, text, integer, text, text, text) TO authenticated;

-- 7B. Dedicated Admin Role Management RPC (Admin-only)
CREATE OR REPLACE FUNCTION public.admin_update_user_role(
    p_target_user_id uuid,
    p_new_role text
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
        RAISE EXCEPTION 'Access denied. Only administrators can change account roles.';
    END IF;

    -- 2. Validate role
    v_clean_role := lower(trim(p_new_role));
    IF v_clean_role NOT IN ('admin', 'class_teacher', 'subject_teacher', 'student') THEN
        RAISE EXCEPTION 'Invalid role: %. Must be admin, class_teacher, subject_teacher, or student.', p_new_role;
    END IF;

    -- 3. Update role
    UPDATE public.profiles
    SET
        role = v_clean_role,
        updated_at = now()
    WHERE id = p_target_user_id
    RETURNING * INTO v_updated_profile;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile with ID % not found', p_target_user_id;
    END IF;

    RETURN v_updated_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_user_role(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_user_role(uuid, text) TO authenticated;

-- 8. Profile Permissions:
-- Revoke full table UPDATE on public.profiles and grant column-level UPDATE on permitted fields.
-- Students are limited to (display_name, avatar_url, phone, usn).
-- Column 'role' is granted so administrators can manage roles via client/API,
-- strictly guarded by the protect_profile_fields trigger which raises an exception
-- if any non-administrator attempts to alter the role.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_url, phone, usn, role) ON public.profiles TO authenticated;

COMMIT;
