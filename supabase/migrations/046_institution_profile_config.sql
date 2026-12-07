-- ============================================================
-- Migration 046: College-Independent Institution Profile Config
--
-- Ensures all institutional identity columns exist on
-- public.academic_config (defensive even if migration 016
-- was not applied), adds program_label, logo_url, and address,
-- and sets college-independent defaults.
-- ============================================================

BEGIN;

ALTER TABLE public.academic_config
    ADD COLUMN IF NOT EXISTS college_name text NOT NULL DEFAULT 'Institution',
    ADD COLUMN IF NOT EXISTS college_code text NOT NULL DEFAULT 'INST',
    ADD COLUMN IF NOT EXISTS affiliation text DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS program_label text DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS logo_url text DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS address text DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS contact_email text DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS contact_phone text DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS departments text[] NOT NULL DEFAULT ARRAY['CSE', 'ISE', 'ECE', 'AIML', 'MECH', 'CIVIL'];

ALTER TABLE public.academic_config
    ALTER COLUMN college_name SET DEFAULT 'Institution',
    ALTER COLUMN college_code SET DEFAULT 'INST',
    ALTER COLUMN affiliation DROP NOT NULL,
    ALTER COLUMN affiliation SET DEFAULT NULL,
    ALTER COLUMN contact_email DROP NOT NULL,
    ALTER COLUMN contact_email SET DEFAULT NULL,
    ALTER COLUMN contact_phone DROP NOT NULL,
    ALTER COLUMN contact_phone SET DEFAULT NULL;

COMMIT;
