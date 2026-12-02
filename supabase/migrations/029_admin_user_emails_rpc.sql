-- ============================================================
-- Migration 029: Admin Scoped User Email Lookup RPC
-- ============================================================
-- Allows verified, active Administrators to retrieve auth.users
-- emails for users within their authorized college tenant so
-- Student & Teacher directories display actual account emails.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.admin_list_user_emails()
RETURNS TABLE (
    id uuid,
    email text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles AS admin_p
        WHERE admin_p.id = (SELECT auth.uid())
          AND admin_p.role = 'admin'
          AND admin_p.status = 'active'
          AND admin_p.must_change_password = false
    ) THEN
        RAISE EXCEPTION 'Forbidden: Only active administrators who have completed mandatory password setup can list user emails.';
    END IF;

    RETURN QUERY
    SELECT
        p.id,
        u.email::text
    FROM public.profiles AS p
    JOIN auth.users AS u ON u.id = p.id
    WHERE p.college IS NOT NULL
      AND btrim(p.college) <> ''
      AND public.is_authorized_for_college(p.college);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_user_emails() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_user_emails() TO authenticated;

COMMIT;
