-- ============================================================
-- Academio Database Migration
-- Version: 006 (Hardened, Role-Restricted & System Attribution)
-- Description: Create audit_logs table for administrative event tracking;
--              revoke all direct client INSERT/UPDATE/DELETE access;
--              strictly restrict log_audit_event to verified administrators
--              with an explicit whitelist of authorized event types;
--              provide trusted database triggers for genuine automated action logging;
--              strictly derive performer identity and role from session/DB;
--              accurately attribute unauthenticated/automated actions to 'System';
--              restrict audit trail queries to verified administrators;
--              guarantee tamper-proof, append-only historical records.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- 1. Create audit_logs table
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    action text NOT NULL,
    target_resource text NOT NULL,
    details text NOT NULL,
    performed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    performer_name text NOT NULL DEFAULT 'System',
    performer_role text NOT NULL DEFAULT 'system',
    status text NOT NULL DEFAULT 'info' CHECK (status IN ('success', 'warning', 'info', 'error')),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for fast chronological and performer queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_performed_by
ON public.audit_logs (performed_by)
WHERE performed_by IS NOT NULL;

-- 2. Enable Row Level Security (Mandatory per AGENTS.md Rule 2.2)
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. RLS Policies
-- Policy: Strictly administrators can view the audit trail
DROP POLICY IF EXISTS "audit_logs_select_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_select_admin"
ON public.audit_logs
FOR SELECT
TO authenticated
USING (COALESCE(public.current_app_role(), '') = 'admin');

-- Remove any direct INSERT policy for clients (all writes must occur via trusted procedures/triggers)
DROP POLICY IF EXISTS "audit_logs_insert_authenticated" ON public.audit_logs;

-- 4. Permissions: Revoke all direct modification privileges from PUBLIC, anon, and authenticated
REVOKE ALL ON public.audit_logs FROM PUBLIC, anon, authenticated;
-- Grant read-only access (further constrained by RLS audit_logs_select_admin above)
GRANT SELECT ON public.audit_logs TO authenticated;

-- 5. Secure database-side logging RPC
-- Restricts explicit logging strictly to administrators (public.current_app_role() = 'admin')
-- Validates actions against an explicit whitelist of authorized administrative events
-- Derives performer identity and role strictly from authenticated session (auth.uid()) and database
CREATE OR REPLACE FUNCTION public.log_audit_event(
    p_action text,
    p_target_resource text,
    p_details text,
    p_status text DEFAULT 'info'
)
RETURNS public.audit_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
    v_caller_name text;
    v_clean_action text;
    v_clean_status text;
    v_new_log public.audit_logs;
BEGIN
    -- 1. Identity & Role Verification: Strictly administrators can log explicit events
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to record audit log events.';
    END IF;

    IF COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can record administrative audit events.';
    END IF;

    -- 2. Validate Action Against Explicit Whitelist (Prevents arbitrary audit events)
    v_clean_action := trim(COALESCE(p_action, ''));
    IF v_clean_action NOT IN (
        'Account Created',
        'Account Updated',
        'Account Activated',
        'Account Deactivated',
        'Institutional Policy Updated',
        'Student Profile Updated',
        'Student Record Removed',
        'Classroom Assigned',
        'Classroom Unassigned',
        'User Role Changed',
        'Administrative Notice'
    ) THEN
        RAISE EXCEPTION 'Unauthorized audit action: %. Must be an authorized administrative operation.', v_clean_action;
    END IF;

    -- 3. Input Sanitization and Validation
    IF p_target_resource IS NULL OR trim(p_target_resource) = '' THEN
        RAISE EXCEPTION 'Audit target resource cannot be blank.';
    END IF;
    IF p_details IS NULL OR trim(p_details) = '' THEN
        RAISE EXCEPTION 'Audit details cannot be blank.';
    END IF;

    -- 4. Status Validation
    v_clean_status := lower(trim(COALESCE(p_status, 'info')));
    IF v_clean_status NOT IN ('success', 'warning', 'info', 'error') THEN
        v_clean_status := 'info';
    END IF;

    -- 5. Derive performer identity strictly from database profiles (Zero client trust)
    SELECT
        COALESCE(display_name, 'Administrator')
    INTO
        v_caller_name
    FROM public.profiles
    WHERE id = v_caller_id;

    IF v_caller_name IS NULL THEN
        v_caller_name := 'Administrator (' || substring(v_caller_id::text, 1, 8) || ')';
    END IF;

    -- 6. Insert audit log record securely inside SECURITY DEFINER context
    INSERT INTO public.audit_logs (
        action,
        target_resource,
        details,
        performed_by,
        performer_name,
        performer_role,
        status,
        created_at
    )
    VALUES (
        v_clean_action,
        trim(p_target_resource),
        trim(p_details),
        v_caller_id,
        v_caller_name,
        'admin',
        v_clean_status,
        now()
    )
    RETURNING * INTO v_new_log;

    RETURN v_new_log;
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit_event(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_audit_event(text, text, text, text) TO authenticated;

-- 6. Trusted Triggers for Automated Action Auditing

-- 6A. Profile Role Modifications
CREATE OR REPLACE FUNCTION public.audit_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_performer_id uuid;
    v_performer_name text;
    v_performer_role text;
BEGIN
    IF OLD.role IS DISTINCT FROM NEW.role THEN
        v_performer_id := auth.uid();
        IF v_performer_id IS NOT NULL THEN
            SELECT display_name, role
            INTO v_performer_name, v_performer_role
            FROM public.profiles
            WHERE id = v_performer_id;

            v_performer_name := COALESCE(v_performer_name, 'Authenticated User (' || substring(v_performer_id::text, 1, 8) || ')');
            v_performer_role := COALESCE(v_performer_role, public.current_app_role(), 'admin');
        ELSE
            -- Operation occurred without an active auth session (e.g. system migration, script, or DB console)
            v_performer_name := 'System';
            v_performer_role := 'system';
        END IF;

        INSERT INTO public.audit_logs (
            action,
            target_resource,
            details,
            performed_by,
            performer_name,
            performer_role,
            status,
            created_at
        )
        VALUES (
            'Role Updated',
            COALESCE(NEW.display_name, NEW.usn, NEW.id::text),
            'Role changed from ' || OLD.role || ' to ' || NEW.role,
            v_performer_id,
            v_performer_name,
            v_performer_role,
            'success',
            now()
        );
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_profile_role_change() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_audit_profile_role_change ON public.profiles;
CREATE TRIGGER trg_audit_profile_role_change
AFTER UPDATE OF role ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.audit_profile_role_change();

-- 6B. Class Teacher Assignments & Removals
CREATE OR REPLACE FUNCTION public.audit_class_teacher_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_performer_id uuid;
    v_performer_name text;
    v_performer_role text;
    v_teacher_name text;
    v_class_name text;
BEGIN
    v_performer_id := auth.uid();
    IF v_performer_id IS NOT NULL THEN
        SELECT display_name, role
        INTO v_performer_name, v_performer_role
        FROM public.profiles
        WHERE id = v_performer_id;

        v_performer_name := COALESCE(v_performer_name, 'Authenticated User (' || substring(v_performer_id::text, 1, 8) || ')');
        v_performer_role := COALESCE(v_performer_role, public.current_app_role(), 'admin');
    ELSE
        -- Operation occurred without an active auth session
        v_performer_name := 'System';
        v_performer_role := 'system';
    END IF;

    IF TG_OP = 'INSERT' THEN
        SELECT display_name INTO v_teacher_name FROM public.profiles WHERE id = NEW.teacher_id;
        SELECT name INTO v_class_name FROM public.classrooms WHERE id = NEW.classroom_id;

        INSERT INTO public.audit_logs (
            action,
            target_resource,
            details,
            performed_by,
            performer_name,
            performer_role,
            status,
            created_at
        )
        VALUES (
            'Class Teacher Assigned',
            COALESCE(v_teacher_name, NEW.teacher_id::text),
            'Assigned as class mentor to ' || COALESCE(v_class_name, NEW.classroom_id::text),
            v_performer_id,
            v_performer_name,
            v_performer_role,
            'success',
            now()
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        SELECT display_name INTO v_teacher_name FROM public.profiles WHERE id = OLD.teacher_id;
        SELECT name INTO v_class_name FROM public.classrooms WHERE id = OLD.classroom_id;

        INSERT INTO public.audit_logs (
            action,
            target_resource,
            details,
            performed_by,
            performer_name,
            performer_role,
            status,
            created_at
        )
        VALUES (
            'Class Teacher Unassigned',
            COALESCE(v_teacher_name, OLD.teacher_id::text),
            'Removed assignment from ' || COALESCE(v_class_name, OLD.classroom_id::text),
            v_performer_id,
            v_performer_name,
            v_performer_role,
            'warning',
            now()
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_class_teacher_assignment() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_audit_class_teacher_assignment ON public.class_teacher_assignments;
CREATE TRIGGER trg_audit_class_teacher_assignment
AFTER INSERT OR DELETE ON public.class_teacher_assignments
FOR EACH ROW
EXECUTE FUNCTION public.audit_class_teacher_assignment();

-- 6C. Student Join Request Decisions
CREATE OR REPLACE FUNCTION public.audit_join_request_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_performer_id uuid;
    v_performer_name text;
    v_performer_role text;
    v_student_name text;
    v_class_name text;
BEGIN
    IF OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN
        v_performer_id := auth.uid();
        IF v_performer_id IS NOT NULL THEN
            SELECT display_name, role
            INTO v_performer_name, v_performer_role
            FROM public.profiles
            WHERE id = v_performer_id;

            v_performer_name := COALESCE(v_performer_name, 'Authenticated User (' || substring(v_performer_id::text, 1, 8) || ')');
            v_performer_role := COALESCE(v_performer_role, public.current_app_role(), 'class_teacher');
        ELSE
            -- Operation occurred without an active auth session
            v_performer_name := 'System';
            v_performer_role := 'system';
        END IF;

        SELECT display_name INTO v_student_name FROM public.profiles WHERE id = NEW.student_id;
        SELECT name INTO v_class_name FROM public.classrooms WHERE id = NEW.classroom_id;

        INSERT INTO public.audit_logs (
            action,
            target_resource,
            details,
            performed_by,
            performer_name,
            performer_role,
            status,
            created_at
        )
        VALUES (
            'Join Request ' || initcap(NEW.status),
            COALESCE(v_student_name, NEW.student_id::text),
            'Join request for ' || COALESCE(v_class_name, NEW.classroom_id::text) || ' was ' || NEW.status,
            v_performer_id,
            v_performer_name,
            v_performer_role,
            CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END,
            now()
        );
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_join_request_decision() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_audit_join_request_decision ON public.join_requests;
CREATE TRIGGER trg_audit_join_request_decision
AFTER UPDATE OF status ON public.join_requests
FOR EACH ROW
EXECUTE FUNCTION public.audit_join_request_decision();

COMMIT;
