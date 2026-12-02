-- ============================================================
-- Academio Database Migration
-- Version: 019
-- Description: Mandatory First-Login Password Change Tracking
--              (must_change_password) for Admin-Provisioned Teachers,
--              Database-Side auth.users Password-Change Trigger, and
--              RLS / Helper Enforcement.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Add must_change_password column to public.profiles
-- ------------------------------------------------------------
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_must_change_password
ON public.profiles (id)
WHERE must_change_password = true;

-- Remove any legacy/client-callable flag-clearing RPC if present
DROP FUNCTION IF EXISTS public.clear_my_must_change_password();

-- ------------------------------------------------------------
-- 2. Admin RPC: Set or clear must_change_password on target user
-- Strictly restricted to active administrators.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_must_change_password(
    p_target_user_id uuid,
    p_must_change boolean DEFAULT true
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_updated_profile public.profiles;
BEGIN
    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can manage password change requirements.';
    END IF;

    UPDATE public.profiles
    SET
        must_change_password = COALESCE(p_must_change, true),
        updated_at = now()
    WHERE id = p_target_user_id
    RETURNING * INTO v_updated_profile;

    IF v_updated_profile.id IS NULL THEN
        RAISE EXCEPTION 'Target profile not found.';
    END IF;

    RETURN v_updated_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_must_change_password(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_must_change_password(uuid, boolean) TO authenticated;

-- ------------------------------------------------------------
-- 3. Secure Database-Side Trigger on auth.users
-- Clears public.profiles.must_change_password ONLY when the user's
-- encrypted_password in auth.users actually changes.
-- Scoped strictly to WHERE id = NEW.id; cannot affect other users
-- and does not interfere with on_auth_user_created.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_auth_password_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password THEN
        UPDATE public.profiles
        SET
            must_change_password = false,
            updated_at = now()
        WHERE id = NEW.id
          AND must_change_password = true;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_auth_password_changed() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_password_changed ON auth.users;
CREATE TRIGGER on_auth_user_password_changed
AFTER UPDATE OF encrypted_password ON auth.users
FOR EACH ROW
WHEN (NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password)
EXECUTE FUNCTION public.handle_auth_password_changed();

-- ------------------------------------------------------------
-- 4. RLS & Helper Function Enforcement
-- Users with must_change_password = true cannot bypass first-login
-- restriction to access or mutate classrooms, marks, attendance,
-- assignments, or tenant data via API/RLS.
-- Self-profile SELECT via can_view_profile(auth.uid()) remains intact
-- so the client can detect must_change_password = true and prompt
-- supabase.auth.updateUser({ password }).
-- ------------------------------------------------------------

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
      AND p.must_change_password = false
$$;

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
          AND p.must_change_password = false
    )
$$;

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
          AND p.must_change_password = false
    )
$$;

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
          AND p.must_change_password = false
    )
$$;

CREATE OR REPLACE FUNCTION public.current_user_college()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.college
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.status = 'active'
      AND p.must_change_password = false
$$;

COMMIT;
