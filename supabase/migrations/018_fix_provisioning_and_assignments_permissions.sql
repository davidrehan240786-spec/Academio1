-- ============================================================
-- Academio Database Migration
-- Version: 018
-- Description: Fix Assignment Table Permissions and Admin Profile
--              Provisioning Resilience (with strict tenant & role security).
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Table Grants for Assignments & Submissions
-- Fixes "permission denied for table assignments" error by
-- granting required DML privileges to authenticated users and service_role.
-- Note: Trigger functions public.validate_assignment_scope() and
-- public.validate_assignment_submission() are fired internally by
-- triggers (and already configured in Migration 013); authenticated users
-- do not need additional trigger EXECUTE grants here.
-- ------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_submissions TO authenticated;

GRANT ALL ON public.assignments TO service_role;
GRANT ALL ON public.assignment_submissions TO service_role;

-- Ensure future public tables automatically grant table permissions to authenticated and service_role
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;

-- ------------------------------------------------------------
-- 2. Profiles Status Consistency & Backfill
-- Ensures all existing profile rows have status = 'active'
-- when status is NULL or unset.
-- ------------------------------------------------------------

UPDATE public.profiles
SET status = 'active'
WHERE status IS NULL;

-- ------------------------------------------------------------
-- 3. Auth User Profile Trigger Enhancement
-- Preserves Zero Client-Side Privilege Escalation:
-- Public registration without app_metadata strictly creates 'student'.
-- Server-side / Admin console creation with raw_app_meta_data->>'role' = 'admin'
-- safely sets 'admin', preventing caller profile lookup mismatch.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_raw_usn text;
    v_clean_usn text;
    v_raw_sem text;
    v_sem_int integer;
    v_raw_phone text;
    v_clean_phone text;
    v_raw_dept text;
    v_clean_dept text;
    v_raw_sec text;
    v_clean_sec text;
    v_raw_college text;
    v_clean_college text;
    v_raw_name text;
    v_clean_name text;
    v_assigned_role text;
BEGIN
    -- Determine role: strictly enforce 'student' unless server-side app_metadata sets 'admin'
    IF (NEW.raw_app_meta_data ->> 'role') = 'admin' THEN
        v_assigned_role := 'admin';
    ELSE
        v_assigned_role := 'student';
    END IF;

    -- Extract and sanitize display name
    v_raw_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
        'Academio User'
    );
    v_clean_name := substring(v_raw_name from 1 for 100);

    -- Extract self-reported metadata fields
    v_raw_usn := NULLIF(trim(NEW.raw_user_meta_data ->> 'usn'), '');
    v_raw_sem := NULLIF(trim(NEW.raw_user_meta_data ->> 'semester'), '');
    v_raw_phone := NULLIF(trim(NEW.raw_user_meta_data ->> 'phone'), '');
    v_raw_dept := NULLIF(trim(NEW.raw_user_meta_data ->> 'department'), '');
    v_raw_sec := NULLIF(trim(NEW.raw_user_meta_data ->> 'section'), '');
    v_raw_college := NULLIF(trim(NEW.raw_user_meta_data ->> 'college'), '');

    -- Sanitize USN
    IF v_raw_usn IS NOT NULL THEN
        v_clean_usn := upper(v_raw_usn);
        IF length(v_clean_usn) BETWEEN 3 AND 25 AND v_clean_usn ~ '^[0-9A-Z]{3,25}$' THEN
            -- Check for conflict before assigning
            IF EXISTS (
                SELECT 1 FROM public.profiles
                WHERE usn IS NOT NULL AND upper(trim(usn)) = v_clean_usn
            ) THEN
                v_clean_usn := NULL;
            END IF;
        ELSE
            v_clean_usn := NULL;
        END IF;
    ELSE
        v_clean_usn := NULL;
    END IF;

    -- Sanitize Semester
    IF v_raw_sem IS NOT NULL THEN
        BEGIN
            v_sem_int := v_raw_sem::integer;
            IF v_sem_int < 1 OR v_sem_int > 10 THEN
                v_sem_int := NULL;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            v_sem_int := NULL;
        END;
    ELSE
        v_sem_int := NULL;
    END IF;

    -- Sanitize Phone
    IF v_raw_phone IS NOT NULL AND length(v_raw_phone) BETWEEN 7 AND 20 THEN
        v_clean_phone := v_raw_phone;
    ELSE
        v_clean_phone := NULL;
    END IF;

    -- Sanitize Department
    IF v_raw_dept IS NOT NULL AND length(v_raw_dept) <= 100 THEN
        v_clean_dept := v_raw_dept;
    ELSE
        v_clean_dept := NULL;
    END IF;

    -- Sanitize Section
    IF v_raw_sec IS NOT NULL AND length(v_raw_sec) <= 10 THEN
        v_clean_sec := upper(v_raw_sec);
    ELSE
        v_clean_sec := NULL;
    END IF;

    -- Sanitize College
    IF v_raw_college IS NOT NULL AND length(v_raw_college) <= 150 THEN
        v_clean_college := v_raw_college;
    ELSE
        v_clean_college := 'RV College of Engineering';
    END IF;

    -- Insert profile row
    INSERT INTO public.profiles (
        id,
        display_name,
        role,
        usn,
        phone,
        college,
        department,
        semester,
        section,
        status,
        created_at,
        updated_at
    ) VALUES (
        NEW.id,
        v_clean_name,
        v_assigned_role,
        v_clean_usn,
        v_clean_phone,
        v_clean_college,
        v_clean_dept,
        v_sem_int,
        v_clean_sec,
        'active',
        now(),
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        role = CASE
            WHEN (NEW.raw_app_meta_data ->> 'role') = 'admin' THEN 'admin'
            ELSE public.profiles.role
        END,
        status = 'active',
        college = COALESCE(public.profiles.college, EXCLUDED.college),
        updated_at = now();

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

-- ------------------------------------------------------------
-- 4. Admin Profile Bootstrap & Synchronization RPC
-- Security: Strictly trusts server-controlled app_metadata
-- or an existing verified admin row in public.profiles.
-- User-editable user_metadata is NEVER trusted for admin authority.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sync_caller_admin_profile(
    p_display_name text DEFAULT NULL,
    p_college text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
    v_caller_email text;
    v_is_auth_admin boolean;
    v_name text;
    v_college text;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    -- Check ONLY trusted server-controlled app_metadata or an existing admin profile
    v_is_auth_admin := (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        OR EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = v_caller_id AND role = 'admin'
        )
    );

    IF NOT v_is_auth_admin THEN
        RAISE EXCEPTION 'Access denied: Only administrators can execute profile synchronization.';
    END IF;

    v_caller_email := auth.jwt() ->> 'email';
    v_name := COALESCE(
        NULLIF(trim(p_display_name), ''),
        NULLIF(trim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
        NULLIF(trim(auth.jwt() -> 'user_metadata' ->> 'display_name'), ''),
        split_part(COALESCE(v_caller_email, ''), '@', 1),
        'Administrator'
    );
    v_college := COALESCE(
        NULLIF(trim(p_college), ''),
        NULLIF(trim(auth.jwt() -> 'app_metadata' ->> 'college'), ''),
        'RV College of Engineering'
    );

    INSERT INTO public.profiles (
        id,
        display_name,
        role,
        college,
        status,
        created_at,
        updated_at
    ) VALUES (
        v_caller_id,
        v_name,
        'admin',
        v_college,
        'active',
        now(),
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        role = 'admin',
        status = 'active',
        college = COALESCE(public.profiles.college, EXCLUDED.college),
        updated_at = now();

    RETURN jsonb_build_object(
        'success', true,
        'id', v_caller_id,
        'role', 'admin',
        'status', 'active',
        'college', v_college
    );
END;
$$;

REVOKE ALL ON FUNCTION public.sync_caller_admin_profile(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_caller_admin_profile(text, text) TO authenticated;

COMMIT;
