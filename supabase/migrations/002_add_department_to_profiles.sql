-- ============================================================
-- Academio Database Migration
-- Version: 002
-- Description: Add department column to public.profiles and
--              persist department from auth.users.raw_user_meta_data
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- 1. Add nullable department column to public.profiles.
-- Safe for existing rows (existing profiles retain NULL without errors).
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS department text;

-- 2. Update handle_new_auth_user trigger function to copy
-- department from auth.users.raw_user_meta_data.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, display_name, role, department)
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(NEW.raw_user_meta_data ->> 'display_name', ''),
            NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
            NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
            'Student'
        ),
        'student',
        NULLIF(trim(NEW.raw_user_meta_data ->> 'department'), '')
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

-- 3. Ensure permissions remain restricted for auth trigger execution.
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

COMMIT;

