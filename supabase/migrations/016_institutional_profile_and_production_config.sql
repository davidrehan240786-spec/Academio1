-- ============================================================
-- Migration 016: Institutional Profile, College Settings & Production Config
--
-- Adds institutional identity parameters to academic_config:
-- - college_name, college_code, affiliation, contact_email, contact_phone, departments
-- - Provides secure administrator RPC admin_update_institutional_config
-- ============================================================

BEGIN;

-- 1. Add Institutional Identity Columns to public.academic_config
ALTER TABLE public.academic_config
    ADD COLUMN IF NOT EXISTS college_name text NOT NULL DEFAULT 'R.V. College of Engineering (Autonomous)',
    ADD COLUMN IF NOT EXISTS college_code text NOT NULL DEFAULT 'RVCE',
    ADD COLUMN IF NOT EXISTS affiliation text NOT NULL DEFAULT 'Visvesvaraya Technological University (VTU)',
    ADD COLUMN IF NOT EXISTS contact_email text NOT NULL DEFAULT 'principal@rvce.edu.in',
    ADD COLUMN IF NOT EXISTS contact_phone text NOT NULL DEFAULT '+91 80 6717 8000',
    ADD COLUMN IF NOT EXISTS departments text[] NOT NULL DEFAULT ARRAY['CSE', 'ISE', 'ECE', 'AIML', 'MECH', 'CIVIL'];

-- 2. Secure RPC for updating institutional profile
CREATE OR REPLACE FUNCTION public.admin_update_institutional_config(
    p_college_name text DEFAULT NULL,
    p_college_code text DEFAULT NULL,
    p_affiliation text DEFAULT NULL,
    p_contact_email text DEFAULT NULL,
    p_contact_phone text DEFAULT NULL,
    p_departments text[] DEFAULT NULL
)
RETURNS public.academic_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_config public.academic_config;
BEGIN
    IF public.current_app_role() <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only active administrators can update institutional parameters.';
    END IF;

    UPDATE public.academic_config
    SET
        college_name = COALESCE(NULLIF(trim(p_college_name), ''), college_name),
        college_code = COALESCE(NULLIF(trim(p_college_code), ''), college_code),
        affiliation = COALESCE(NULLIF(trim(p_affiliation), ''), affiliation),
        contact_email = COALESCE(NULLIF(trim(p_contact_email), ''), contact_email),
        contact_phone = COALESCE(NULLIF(trim(p_contact_phone), ''), contact_phone),
        departments = COALESCE(p_departments, departments),
        updated_at = now()
    WHERE id = 1
    RETURNING * INTO v_config;

    RETURN v_config;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_institutional_config(text, text, text, text, text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_institutional_config(text, text, text, text, text, text[]) TO authenticated;

COMMIT;
