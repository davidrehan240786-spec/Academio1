-- ============================================================
-- Academio Database Migration
-- Version: 012
-- Description: Persistent Academic Alerts & In-App Notifications
--              with hardened role-based boundaries, student isolation,
--              classroom scoping, subject-allocation verification,
--              fail-closed college tenant boundaries, and read-status tracking.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Create public.notifications table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title text NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    message text NOT NULL CHECK (length(trim(message)) > 0),
    type text NOT NULL CHECK (type IN (
        'attendance_warning',
        'attendance_critical',
        'ia_warning',
        'ia_decline',
        'assignment_overdue',
        'join_request',
        'correction_request',
        'system'
    )),
    severity text NOT NULL DEFAULT 'normal'
        CHECK (severity IN ('critical', 'high', 'normal', 'low')),
    related_record_type text CHECK (related_record_type IS NULL OR related_record_type IN (
        'classroom',
        'subject',
        'attendance',
        'ia_marks',
        'join_request',
        'correction_request'
    )),
    related_record_id uuid,
    classroom_id uuid REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id uuid REFERENCES public.subjects(id) ON DELETE CASCADE,
    college_id text DEFAULT 'all',
    is_read boolean NOT NULL DEFAULT false,
    read_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Enforce classroom requirement whenever a subject is specified
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_notifications_subject_requires_classroom'
    ) THEN
        ALTER TABLE public.notifications
            ADD CONSTRAINT chk_notifications_subject_requires_classroom
            CHECK (subject_id IS NULL OR classroom_id IS NOT NULL);
    END IF;
END $$;

-- ------------------------------------------------------------
-- 2. Performance Indexes for Recipient, Unread Status & Scoping
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_id
    ON public.notifications (recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_unread
    ON public.notifications (recipient_id, is_read)
    WHERE is_read = false;

CREATE INDEX IF NOT EXISTS idx_notifications_classroom_id
    ON public.notifications (classroom_id)
    WHERE classroom_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_subject_id
    ON public.notifications (subject_id)
    WHERE subject_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_college_id
    ON public.notifications (college_id);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at
    ON public.notifications (created_at DESC);

-- ------------------------------------------------------------
-- 3. Enable Row Level Security (Mandatory per AGENTS.md Rule 2.2)
-- ------------------------------------------------------------
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 4. Trusted Validation Functions (Security Definer with Clean Search Path)
-- ------------------------------------------------------------

/**
 * Validate notification insertion boundaries:
 * - Ensures authenticated caller is active.
 * - Validates recipient profile existence, role, status, and institutional college.
 * - Cross-table validation: subject must belong to specified classroom.
 * - Class Teacher: verifies caller is assigned class teacher, recipient is an active
 *   student enrolled in the classroom, and caller/recipient college matches (fail-closed).
 * - Subject Teacher: verifies caller is assigned to classroom-subject pair, subject belongs
 *   to classroom, recipient is an active student enrolled in the classroom, and college matches (fail-closed).
 * - Blocks unprivileged students from dispatching arbitrary notifications.
 * - Synchronizes read_at if is_read is pre-populated on insert.
 * - Documents service_role trusted backend bypass for automated alerts.
 */
CREATE OR REPLACE FUNCTION public.notifications_validate_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
    v_caller_role text;
    v_caller_status text;
    v_caller_college text;
    v_recipient_role text;
    v_recipient_status text;
    v_recipient_college text;
BEGIN
    v_caller_id := (SELECT auth.uid());

    -- ------------------------------------------------------------
    -- SERVICE_ROLE / TRUSTED BACKEND VS AUTHENTICATED USER INSERTS:
    -- When inserts are initiated by service_role (e.g. Supabase Edge Functions,
    -- background automated jobs, cron workers, or system event handlers),
    -- auth.uid() evaluates to NULL.
    -- In this trusted backend context, caller-role checks are intentionally
    -- bypassed to permit autonomous dispatch of academic alerts, system notices,
    -- and automated shortage warnings. Structural integrity checks (recipient profile
    -- existence, subject-classroom validity, and read_at synchronization) remain
    -- strictly enforced for all callers.
    -- Conversely, ordinary authenticated users (admins, teachers, students) always
    -- possess a non-null auth.uid() and are strictly subjected to caller-role
    -- validation and fail-closed tenant boundary enforcement.
    -- ------------------------------------------------------------
    IF v_caller_id IS NOT NULL THEN
        SELECT p.role, p.status, p.college
        INTO v_caller_role, v_caller_status, v_caller_college
        FROM public.profiles AS p
        WHERE p.id = v_caller_id;

        IF v_caller_status IS DISTINCT FROM 'active' THEN
            RAISE EXCEPTION 'Only active accounts may dispatch notifications';
        END IF;
    END IF;

    -- Validate recipient profile existence, role, status, and college
    SELECT p.role, p.status, p.college
    INTO v_recipient_role, v_recipient_status, v_recipient_college
    FROM public.profiles AS p
    WHERE p.id = NEW.recipient_id;

    IF v_recipient_role IS NULL THEN
        RAISE EXCEPTION 'Recipient profile does not exist';
    END IF;

    -- 1. Cross-table validation: Subject must belong to classroom
    IF NEW.subject_id IS NOT NULL THEN
        IF NEW.classroom_id IS NULL THEN
            RAISE EXCEPTION 'Subject-specific notifications must specify an associated classroom';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.subject_teacher_assignments AS sta
            WHERE sta.classroom_id = NEW.classroom_id
              AND sta.subject_id = NEW.subject_id
        ) THEN
            RAISE EXCEPTION 'Subject does not belong to the specified classroom';
        END IF;
    END IF;

    -- 2. Class Teacher validation
    IF v_caller_role = 'class_teacher' THEN
        IF NEW.classroom_id IS NULL THEN
            RAISE EXCEPTION 'Class teachers can only dispatch notifications within their assigned classroom';
        END IF;

        IF NOT public.is_class_teacher_of(NEW.classroom_id) THEN
            RAISE EXCEPTION 'Class teachers cannot dispatch notifications outside their assigned classroom';
        END IF;

        -- Recipient must be an active student enrolled in the assigned classroom
        IF v_recipient_role <> 'student' THEN
            RAISE EXCEPTION 'Class teachers can only dispatch notifications to students';
        END IF;

        IF v_recipient_status <> 'active' THEN
            RAISE EXCEPTION 'Cannot dispatch notification to an inactive or suspended student';
        END IF;

        IF NOT public.is_student_enrolled(NEW.classroom_id, NEW.recipient_id) THEN
            RAISE EXCEPTION 'Recipient is not an active enrolled student in this classroom';
        END IF;

        -- Fail-closed institutional college boundary validation
        IF v_caller_college IS NULL OR trim(v_caller_college) = '' THEN
            RAISE EXCEPTION 'Teacher institutional college is not configured; cannot safely dispatch notifications across tenant boundary';
        END IF;

        IF v_recipient_college IS NULL OR trim(v_recipient_college) = '' THEN
            RAISE EXCEPTION 'Recipient student institutional college is not configured; cannot safely dispatch notifications across tenant boundary';
        END IF;

        IF v_recipient_college <> v_caller_college THEN
            RAISE EXCEPTION 'Recipient student belongs to a different college than the class teacher';
        END IF;

        -- Bind notification to verified institutional college
        NEW.college_id := v_caller_college;

    -- 3. Subject Teacher validation
    ELSIF v_caller_role = 'subject_teacher' THEN
        IF NEW.classroom_id IS NULL OR NEW.subject_id IS NULL THEN
            RAISE EXCEPTION 'Subject teachers must specify both assigned classroom and subject';
        END IF;

        IF NOT public.is_subject_teacher_of(NEW.classroom_id, NEW.subject_id) THEN
            RAISE EXCEPTION 'Subject teachers cannot dispatch notifications outside their assigned classroom and subject pair';
        END IF;

        -- Recipient must be an active student enrolled in the classroom
        IF v_recipient_role <> 'student' THEN
            RAISE EXCEPTION 'Subject teachers can only dispatch notifications to students';
        END IF;

        IF v_recipient_status <> 'active' THEN
            RAISE EXCEPTION 'Cannot dispatch notification to an inactive or suspended student';
        END IF;

        IF NOT public.is_student_enrolled(NEW.classroom_id, NEW.recipient_id) THEN
            RAISE EXCEPTION 'Recipient is not an active enrolled student in this classroom';
        END IF;

        -- Fail-closed institutional college boundary validation
        IF v_caller_college IS NULL OR trim(v_caller_college) = '' THEN
            RAISE EXCEPTION 'Teacher institutional college is not configured; cannot safely dispatch notifications across tenant boundary';
        END IF;

        IF v_recipient_college IS NULL OR trim(v_recipient_college) = '' THEN
            RAISE EXCEPTION 'Recipient student institutional college is not configured; cannot safely dispatch notifications across tenant boundary';
        END IF;

        IF v_recipient_college <> v_caller_college THEN
            RAISE EXCEPTION 'Recipient student belongs to a different college than the subject teacher';
        END IF;

        -- Bind notification to verified institutional college
        NEW.college_id := v_caller_college;

    -- 4. Student validation: Students cannot self-dispatch notifications
    ELSIF v_caller_role = 'student' THEN
        RAISE EXCEPTION 'Students are not authorized to dispatch notifications';
    END IF;

    -- 5. Normalize college_id if empty or unassigned (e.g. admin or backend dispatch)
    IF NEW.college_id IS NULL OR trim(NEW.college_id) = '' THEN
        IF v_recipient_college IS NOT NULL AND trim(v_recipient_college) <> '' THEN
            NEW.college_id := v_recipient_college;
        ELSE
            NEW.college_id := 'all';
        END IF;
    END IF;

    -- 6. Synchronize read_at if is_read is already set on insert
    IF NEW.is_read = true AND NEW.read_at IS NULL THEN
        NEW.read_at := now();
    ELSIF NEW.is_read = false THEN
        NEW.read_at := NULL;
    END IF;

    RETURN NEW;
END;
$$;

/**
 * Enforce update immutability and automatic read_at timestamp synchronization:
 * - Automatically synchronizes read_at for BOTH administrators and recipients.
 * - Administrators retain full authorized management permissions over other fields.
 * - Non-admin recipients can ONLY update is_read and read_at on their own notifications.
 * - Title, message, type, severity, recipient, scopes, and created_at are strictly immutable for non-admins.
 */
CREATE OR REPLACE FUNCTION public.notifications_enforce_update_permissions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- 1. Auto-synchronize read_at timestamp based on is_read for ALL updates (admin, recipient, and backend)
    IF NEW.is_read = true AND (OLD.is_read = false OR OLD.read_at IS NULL) THEN
        NEW.read_at := now();
    ELSIF NEW.is_read = false THEN
        NEW.read_at := NULL;
    END IF;

    -- 2. Administrators retain unrestricted management permissions over remaining fields
    IF public.current_app_role() = 'admin' THEN
        RETURN NEW;
    END IF;

    -- 3. Non-admins: caller must be the intended recipient
    IF OLD.recipient_id IS DISTINCT FROM (SELECT auth.uid()) THEN
        RAISE EXCEPTION 'Unauthorized: Only the recipient or an administrator can update this notification';
    END IF;

    -- 4. Immutable fields: prevent altering notification contents, recipient, or metadata
    IF NEW.recipient_id IS DISTINCT FROM OLD.recipient_id THEN
        RAISE EXCEPTION 'Notification recipient (recipient_id) cannot be modified';
    END IF;

    IF NEW.title IS DISTINCT FROM OLD.title THEN
        RAISE EXCEPTION 'Notification title cannot be modified';
    END IF;

    IF NEW.message IS DISTINCT FROM OLD.message THEN
        RAISE EXCEPTION 'Notification message cannot be modified';
    END IF;

    IF NEW.type IS DISTINCT FROM OLD.type THEN
        RAISE EXCEPTION 'Notification type cannot be modified';
    END IF;

    IF NEW.severity IS DISTINCT FROM OLD.severity THEN
        RAISE EXCEPTION 'Notification severity cannot be modified';
    END IF;

    IF NEW.related_record_type IS DISTINCT FROM OLD.related_record_type THEN
        RAISE EXCEPTION 'Notification related_record_type cannot be modified';
    END IF;

    IF NEW.related_record_id IS DISTINCT FROM OLD.related_record_id THEN
        RAISE EXCEPTION 'Notification related_record_id cannot be modified';
    END IF;

    IF NEW.classroom_id IS DISTINCT FROM OLD.classroom_id THEN
        RAISE EXCEPTION 'Notification classroom_id cannot be modified';
    END IF;

    IF NEW.subject_id IS DISTINCT FROM OLD.subject_id THEN
        RAISE EXCEPTION 'Notification subject_id cannot be modified';
    END IF;

    IF NEW.college_id IS DISTINCT FROM OLD.college_id THEN
        RAISE EXCEPTION 'Notification college_id cannot be modified';
    END IF;

    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Notification creation timestamp cannot be modified';
    END IF;

    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 5. RLS SELECT Policies (Recipient & Role Scoped)
-- ------------------------------------------------------------

-- Admin: Can view all notifications across all institutions
DROP POLICY IF EXISTS notifications_admin_select ON public.notifications;
CREATE POLICY notifications_admin_select
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (public.current_app_role() = 'admin');

-- Recipient: Users can always view their own direct notifications
DROP POLICY IF EXISTS notifications_recipient_select ON public.notifications;
CREATE POLICY notifications_recipient_select
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (recipient_id = (SELECT auth.uid()));

-- Class Teacher: View own notifications + notifications for active students in assigned classroom with matching institutional college
DROP POLICY IF EXISTS notifications_class_teacher_select ON public.notifications;
CREATE POLICY notifications_class_teacher_select
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'class_teacher'
        AND (
            recipient_id = (SELECT auth.uid())
            OR (
                classroom_id IS NOT NULL
                AND public.is_class_teacher_of(classroom_id)
                AND public.is_student_enrolled(classroom_id, recipient_id)
                AND EXISTS (
                    SELECT 1
                    FROM public.profiles AS sp
                    JOIN public.profiles AS tp ON tp.id = (SELECT auth.uid())
                    WHERE sp.id = notifications.recipient_id
                      AND sp.role = 'student'
                      AND sp.status = 'active'
                      AND tp.college IS NOT NULL
                      AND trim(tp.college) <> ''
                      AND sp.college IS NOT NULL
                      AND trim(sp.college) <> ''
                      AND sp.college = tp.college
                )
            )
        )
    );

-- Subject Teacher: View own notifications + notifications for active students in taught classroom-subject pair with matching institutional college
DROP POLICY IF EXISTS notifications_subject_teacher_select ON public.notifications;
CREATE POLICY notifications_subject_teacher_select
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'subject_teacher'
        AND (
            recipient_id = (SELECT auth.uid())
            OR (
                classroom_id IS NOT NULL
                AND subject_id IS NOT NULL
                AND public.is_subject_teacher_of(classroom_id, subject_id)
                AND EXISTS (
                    SELECT 1
                    FROM public.subject_teacher_assignments AS sta
                    WHERE sta.classroom_id = notifications.classroom_id
                      AND sta.subject_id = notifications.subject_id
                )
                AND public.is_student_enrolled(classroom_id, recipient_id)
                AND EXISTS (
                    SELECT 1
                    FROM public.profiles AS sp
                    JOIN public.profiles AS tp ON tp.id = (SELECT auth.uid())
                    WHERE sp.id = notifications.recipient_id
                      AND sp.role = 'student'
                      AND sp.status = 'active'
                      AND tp.college IS NOT NULL
                      AND trim(tp.college) <> ''
                      AND sp.college IS NOT NULL
                      AND trim(sp.college) <> ''
                      AND sp.college = tp.college
                )
            )
        )
    );

-- Student: Strictly restricted to their own notifications
DROP POLICY IF EXISTS notifications_student_select ON public.notifications;
CREATE POLICY notifications_student_select
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'student'
        AND recipient_id = (SELECT auth.uid())
    );

-- ------------------------------------------------------------
-- 6. RLS INSERT Policies (Publishing & Alert Dispatch Boundaries)
-- ------------------------------------------------------------

-- Admin: Can dispatch notifications to any recipient
DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
CREATE POLICY notifications_admin_insert
    ON public.notifications
    FOR INSERT
    TO authenticated
    WITH CHECK (public.current_app_role() = 'admin');

-- Class Teacher: Can dispatch notifications to active students enrolled in their assigned classroom
DROP POLICY IF EXISTS notifications_class_teacher_insert ON public.notifications;
CREATE POLICY notifications_class_teacher_insert
    ON public.notifications
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() = 'class_teacher'
        AND classroom_id IS NOT NULL
        AND public.is_class_teacher_of(classroom_id)
        AND public.is_student_enrolled(classroom_id, recipient_id)
        AND EXISTS (
            SELECT 1
            FROM public.profiles AS sp
            JOIN public.profiles AS tp ON tp.id = (SELECT auth.uid())
            WHERE sp.id = recipient_id
              AND sp.role = 'student'
              AND sp.status = 'active'
              AND tp.college IS NOT NULL
              AND trim(tp.college) <> ''
              AND sp.college IS NOT NULL
              AND trim(sp.college) <> ''
              AND sp.college = tp.college
        )
    );

-- Subject Teacher: Can dispatch notifications to active students in their assigned courses
DROP POLICY IF EXISTS notifications_subject_teacher_insert ON public.notifications;
CREATE POLICY notifications_subject_teacher_insert
    ON public.notifications
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() = 'subject_teacher'
        AND classroom_id IS NOT NULL
        AND subject_id IS NOT NULL
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND EXISTS (
            SELECT 1
            FROM public.subject_teacher_assignments AS sta
            WHERE sta.classroom_id = classroom_id
              AND sta.subject_id = subject_id
        )
        AND public.is_student_enrolled(classroom_id, recipient_id)
        AND EXISTS (
            SELECT 1
            FROM public.profiles AS sp
            JOIN public.profiles AS tp ON tp.id = (SELECT auth.uid())
            WHERE sp.id = recipient_id
              AND sp.role = 'student'
              AND sp.status = 'active'
              AND tp.college IS NOT NULL
              AND trim(tp.college) <> ''
              AND sp.college IS NOT NULL
              AND trim(sp.college) <> ''
              AND sp.college = tp.college
        )
    );

-- ------------------------------------------------------------
-- 7. RLS UPDATE Policies (Read Status Toggle)
-- ------------------------------------------------------------

-- Admin: Can update any notification
DROP POLICY IF EXISTS notifications_admin_update ON public.notifications;
CREATE POLICY notifications_admin_update
    ON public.notifications
    FOR UPDATE
    TO authenticated
    USING (public.current_app_role() = 'admin')
    WITH CHECK (public.current_app_role() = 'admin');

-- Recipient: Users can update read status on their own notifications
DROP POLICY IF EXISTS notifications_recipient_update ON public.notifications;
CREATE POLICY notifications_recipient_update
    ON public.notifications
    FOR UPDATE
    TO authenticated
    USING (recipient_id = (SELECT auth.uid()))
    WITH CHECK (recipient_id = (SELECT auth.uid()));

-- ------------------------------------------------------------
-- 8. RLS DELETE Policies (Dismissal / Deletion)
-- ------------------------------------------------------------

-- Admin: Can delete any notification
DROP POLICY IF EXISTS notifications_admin_delete ON public.notifications;
CREATE POLICY notifications_admin_delete
    ON public.notifications
    FOR DELETE
    TO authenticated
    USING (public.current_app_role() = 'admin');

-- Recipient: Users can dismiss their own notifications
DROP POLICY IF EXISTS notifications_recipient_delete ON public.notifications;
CREATE POLICY notifications_recipient_delete
    ON public.notifications
    FOR DELETE
    TO authenticated
    USING (recipient_id = (SELECT auth.uid()));

-- ------------------------------------------------------------
-- 9. Triggers: Insertion Validation & Update Timestamp Synchronization
-- ------------------------------------------------------------
DROP TRIGGER IF EXISTS notifications_validate_insert_trigger ON public.notifications;
CREATE TRIGGER notifications_validate_insert_trigger
    BEFORE INSERT ON public.notifications
    FOR EACH ROW
    EXECUTE FUNCTION public.notifications_validate_insert();

DROP TRIGGER IF EXISTS notifications_enforce_update_permissions_trigger ON public.notifications;
CREATE TRIGGER notifications_enforce_update_permissions_trigger
    BEFORE UPDATE ON public.notifications
    FOR EACH ROW
    EXECUTE FUNCTION public.notifications_enforce_update_permissions();

-- ------------------------------------------------------------
-- 10. Permissions & Role Grants
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.notifications_validate_insert() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notifications_validate_insert() TO authenticated;

REVOKE ALL ON FUNCTION public.notifications_enforce_update_permissions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notifications_enforce_update_permissions() TO authenticated;

REVOKE ALL ON public.notifications FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

COMMIT;
