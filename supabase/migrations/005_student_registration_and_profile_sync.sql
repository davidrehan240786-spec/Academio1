-- ============================================================
-- Academio Database Migration
-- Version: 005
-- Description: Align student registration and profile data flow:
--              1. Capture initial registration metadata (USN, phone, department,
--                 semester, section, college) into public.profiles on signup.
--              2. Acquire transaction-level advisory lock on normalized USN to
--                 serialize concurrent signups and eliminate race conditions.
--              3. Pre-check USN uniqueness with the unique index as final protection.
--              4. Enforce ON CONFLICT (id) DO NOTHING to preserve profile immutability
--                 and prevent replay attacks or post-creation metadata tampering.
--              5. Safely validate semester with strict bounded regex prior to integer
--                 casting, eliminating integer overflow vulnerabilities.
--              6. Validate contact phone length against Migration 004 check constraint
--                 (7 to 20 characters) prior to insertion.
--              7. Enforce strict zero client-side privilege escalation (role hardcoded to 'student').
--              8. Retain Migration 004's governance: self-reported signup metadata establishes
--                 baseline student records, while all subsequent profile mutations are
--                 strictly protected by Migration 004's protect_profile_fields trigger.
--              9. Avoid redundant permission grants already established in Migration 004.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ============================================================
-- 1. Trigger Function: handle_new_auth_user()
-- ============================================================
-- Architecture Note:
-- - Concurrency & USN Uniqueness:
--   Concurrent signup requests attempting to register with the same USN
--   acquire a transaction-level advisory lock (pg_advisory_xact_lock) derived
--   from the normalized USN hash. This serializes execution: the first transaction
--   claims the USN, while the waiting transaction sees the committed record in its
--   subsequent EXISTS check, safely setting its USN to NULL instead of failing.
--   The unique index profiles_usn_unique_idx acts as the final definitive barrier.
-- - Self-Reported vs Admin-Managed Fields:
--   During initial user signup, the student provides self-reported baseline
--   information (full name, department, semester, section, phone, USN).
--   This trigger sanitizes and saves those baseline fields into public.profiles.
--   Once created, Migration 004's protect_profile_fields trigger strictly locks
--   all institutional fields (college, department, semester, section) and role,
--   permitting changes only via verified administrator RPCs.
-- - Profile Protection:
--   ON CONFLICT (id) DO NOTHING guarantees that an existing profile row cannot
--   be overwritten or reset by subsequent auth events or malicious re-triggers.
-- ============================================================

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
BEGIN
    -- 1. USN Validation & Normalization
    -- Extract raw USN from metadata ('usn' or legacy 'identifier')
    v_raw_usn := COALESCE(
        NEW.raw_user_meta_data ->> 'usn',
        NEW.raw_user_meta_data ->> 'identifier',
        ''
    );
    v_clean_usn := upper(trim(v_raw_usn));

    -- Validate against Migration 004 constraints: 3-25 alphanumeric characters
    IF length(v_clean_usn) NOT BETWEEN 3 AND 25 OR v_clean_usn !~ '^[0-9A-Z]{3,25}$' THEN
        v_clean_usn := NULL;
    END IF;

    -- Concurrency Protection & USN Uniqueness Check:
    -- Acquire transaction-level advisory lock on the normalized USN hash.
    -- This serializes concurrent signups for the identical USN, allowing the second
    -- transaction to see the first transaction's committed USN and safely fall back to NULL.
    -- The lock is automatically released upon transaction COMMIT or ROLLBACK.
    IF v_clean_usn IS NOT NULL THEN
        PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('academio_usn:' || v_clean_usn));

        IF EXISTS (
            SELECT 1 FROM public.profiles
            WHERE upper(trim(usn)) = v_clean_usn
        ) THEN
            v_clean_usn := NULL;
        END IF;
    END IF;

    -- 2. Semester Safe Validation (Prevents Integer Overflow)
    -- Bounded regex strictly matching numbers 1 to 10 before casting to integer
    v_raw_sem := trim(COALESCE(NEW.raw_user_meta_data ->> 'semester', ''));
    IF v_raw_sem ~ '^(?:[1-9]|10)$' THEN
        v_sem_int := v_raw_sem::integer;
    ELSE
        v_sem_int := NULL;
    END IF;

    -- 3. Phone Validation Against Migration 004 Check Constraint
    -- check_profiles_phone constraint requires length between 7 and 20 characters
    v_raw_phone := trim(COALESCE(NEW.raw_user_meta_data ->> 'phone', ''));
    IF length(v_raw_phone) BETWEEN 7 AND 20 THEN
        v_clean_phone := v_raw_phone;
    ELSE
        v_clean_phone := NULL;
    END IF;

    -- 4. Department Sanitization
    v_raw_dept := trim(COALESCE(NEW.raw_user_meta_data ->> 'department', ''));
    IF v_raw_dept = '' OR length(v_raw_dept) > 100 THEN
        v_clean_dept := NULL;
    ELSE
        v_clean_dept := v_raw_dept;
    END IF;

    -- 5. Section Sanitization
    v_raw_sec := upper(trim(COALESCE(NEW.raw_user_meta_data ->> 'section', '')));
    IF v_raw_sec = '' OR length(v_raw_sec) > 10 THEN
        v_clean_sec := NULL;
    ELSE
        v_clean_sec := v_raw_sec;
    END IF;

    -- 6. College Affiliation
    v_raw_college := trim(COALESCE(NEW.raw_user_meta_data ->> 'college', ''));
    IF v_raw_college = '' OR length(v_raw_college) > 150 THEN
        v_clean_college := NULL;
    ELSE
        v_clean_college := v_raw_college;
    END IF;

    -- 7. Display Name Resolution
    v_raw_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
        'Student'
    );
    IF length(v_raw_name) > 100 THEN
        v_clean_name := substr(v_raw_name, 1, 100);
    ELSE
        v_clean_name := v_raw_name;
    END IF;

    -- 8. Defensive Insert
    -- - Zero Privilege Escalation: role strictly hardcoded to 'student'
    -- - ON CONFLICT (id) DO NOTHING preserves existing profile state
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
        v_clean_name,
        'student',
        v_clean_dept,
        v_clean_usn,
        v_clean_phone,
        v_clean_college,
        v_sem_int,
        v_clean_sec
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

-- Revoke execution from PUBLIC to prevent unauthorized direct invocation
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

COMMIT;
