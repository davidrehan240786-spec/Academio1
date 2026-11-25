-- ============================================================
-- Academio Database Migration
-- Version: 011
-- Description: Persistent Announcements & Institutional Circulars
--              with hardened role-scoped publication, strict
--              ownership immutability, college tenant boundaries,
--              and cross-table subject-classroom validation.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Create public.announcements table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    content text NOT NULL CHECK (length(trim(content)) > 0),
    category text NOT NULL DEFAULT 'General'
        CHECK (category IN ('Circular', 'Exam', 'Academic', 'General')),
    priority text NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('urgent', 'high', 'normal')),
    target_role text NOT NULL DEFAULT 'all'
        CHECK (target_role IN ('all', 'students', 'teachers', 'class_teachers')),
    college_id text DEFAULT 'all',
    classroom_id uuid REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id uuid REFERENCES public.subjects(id) ON DELETE CASCADE,
    author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    author_name text NOT NULL CHECK (length(trim(author_name)) > 0),
    author_role text NOT NULL
        CHECK (author_role IN ('admin', 'class_teacher', 'subject_teacher', 'teacher')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_announcements_subject_needs_classroom
        CHECK (subject_id IS NULL OR classroom_id IS NOT NULL),
    CONSTRAINT chk_announcements_college_all_only_global
        CHECK (college_id IS NULL OR college_id <> 'all' OR (classroom_id IS NULL AND subject_id IS NULL))
);

-- ------------------------------------------------------------
-- Defensive Data Normalization & Constraint Verification
-- (Normalizes any pre-existing records if table was deployed previously)
-- ------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'announcements'
    ) THEN
        -- Normalize any pre-existing records where college_id was set to 'all' for classroom notices
        UPDATE public.announcements
        SET college_id = NULL
        WHERE college_id = 'all' AND (classroom_id IS NOT NULL OR subject_id IS NOT NULL);

        -- Ensure constraint is attached if table already existed prior to this constraint
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'chk_announcements_college_all_only_global'
        ) THEN
            ALTER TABLE public.announcements
                ADD CONSTRAINT chk_announcements_college_all_only_global
                CHECK (college_id IS NULL OR college_id <> 'all' OR (classroom_id IS NULL AND subject_id IS NULL));
        END IF;
    END IF;
END $$;

-- ------------------------------------------------------------
-- 2. Performance Indexes for Timeline, Scoping & Role Lookups
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_announcements_created_at
    ON public.announcements (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_announcements_classroom_id
    ON public.announcements (classroom_id)
    WHERE classroom_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_subject_id
    ON public.announcements (subject_id)
    WHERE subject_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_author_id
    ON public.announcements (author_id)
    WHERE author_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_target_role
    ON public.announcements (target_role);

CREATE INDEX IF NOT EXISTS idx_announcements_college_id
    ON public.announcements (college_id);

-- ------------------------------------------------------------
-- 3. Enable Row Level Security (Mandatory per AGENTS.md Rule 2.2)
-- ------------------------------------------------------------
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 4. Trusted Validation Functions (Security Definer with Clean Search Path)
-- ------------------------------------------------------------

/**
 * Validate announcement insertion boundaries:
 * - Ensures caller is authenticated and active.
 * - Forces author_id to caller's auth.uid().
 * - Enforces verified author_name from caller's genuine profile display_name (preventing spoofing).
 * - Validates author_role matches caller's genuine profile role.
 * - Validates class teachers only publish within assigned classrooms.
 * - Validates subject teachers only publish within assigned course/classroom combinations.
 * - Enforces subject-classroom relationship via public.subject_teacher_assignments.
 * - Enforces college tenant boundary: college_id = 'all' is strictly restricted to
 *   institution-wide announcements (classroom_id and subject_id IS NULL).
 *   Classroom/course announcements are bound to the caller's actual college.
 */
CREATE OR REPLACE FUNCTION public.announcements_validate_insert()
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
    v_caller_name text;
BEGIN
    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to publish announcements';
    END IF;

    -- Fetch caller's genuine profile state
    SELECT p.role, p.status, p.college, p.display_name
    INTO v_caller_role, v_caller_status, v_caller_college, v_caller_name
    FROM public.profiles AS p
    WHERE p.id = v_caller_id;

    IF v_caller_id IS NULL OR v_caller_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Only active accounts may publish announcements';
    END IF;

    -- 1. Enforce author_id ownership
    IF NEW.author_id IS NULL THEN
        NEW.author_id := v_caller_id;
    ELSIF NEW.author_id <> v_caller_id THEN
        -- Non-admins cannot forge author_id
        IF v_caller_role <> 'admin' THEN
            RAISE EXCEPTION 'Cannot publish announcement on behalf of another user (author_id mismatch)';
        END IF;
    END IF;

    -- 2. Enforce verified author_name (prevent spoofing publisher identity)
    IF v_caller_name IS NOT NULL AND trim(v_caller_name) <> '' THEN
        IF v_caller_role <> 'admin' THEN
            -- Non-admins must strictly use their genuine verified profile display_name
            NEW.author_name := trim(v_caller_name);
        ELSIF NEW.author_name IS NULL OR trim(NEW.author_name) = '' THEN
            NEW.author_name := trim(v_caller_name);
        ELSE
            NEW.author_name := trim(NEW.author_name);
        END IF;
    ELSE
        NEW.author_name := COALESCE(NULLIF(trim(NEW.author_name), ''), 'Institutional Faculty');
    END IF;

    -- 3. Validate author_role matches genuine role
    IF v_caller_role = 'admin' THEN
        IF NEW.author_role <> 'admin' THEN
            NEW.author_role := 'admin';
        END IF;
    ELSIF v_caller_role = 'class_teacher' THEN
        IF NEW.author_role <> 'class_teacher' THEN
            NEW.author_role := 'class_teacher';
        END IF;
    ELSIF v_caller_role = 'subject_teacher' THEN
        IF NEW.author_role NOT IN ('subject_teacher', 'teacher') THEN
            NEW.author_role := 'subject_teacher';
        END IF;
    ELSE
        RAISE EXCEPTION 'Role % is not authorized to publish announcements', v_caller_role;
    END IF;

    -- 4. Scope validation by role
    IF v_caller_role = 'class_teacher' THEN
        IF NEW.classroom_id IS NULL THEN
            RAISE EXCEPTION 'Class teachers can only publish announcements for their assigned classroom';
        END IF;
        IF NOT public.is_class_teacher_of(NEW.classroom_id) THEN
            RAISE EXCEPTION 'Class teachers cannot publish notices outside their assigned classroom';
        END IF;
    ELSIF v_caller_role = 'subject_teacher' THEN
        IF NEW.classroom_id IS NULL OR NEW.subject_id IS NULL THEN
            RAISE EXCEPTION 'Subject teachers must specify both assigned classroom and subject';
        END IF;
        IF NOT public.is_subject_teacher_of(NEW.classroom_id, NEW.subject_id) THEN
            RAISE EXCEPTION 'Subject teachers cannot publish outside their assigned classroom and subject combination';
        END IF;
    END IF;

    -- 5. Cross-table validation: Subject must belong to classroom
    IF NEW.classroom_id IS NOT NULL AND NEW.subject_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.subject_teacher_assignments AS sta
            WHERE sta.classroom_id = NEW.classroom_id
              AND sta.subject_id = NEW.subject_id
        ) THEN
            RAISE EXCEPTION 'Selected subject does not belong to the selected classroom';
        END IF;
    END IF;

    -- 6. College tenant boundary enforcement:
    -- college_id = 'all' is strictly prohibited for classroom or subject notices
    IF (NEW.classroom_id IS NOT NULL OR NEW.subject_id IS NOT NULL) THEN
        IF NEW.college_id = 'all' THEN
            IF v_caller_college IS NOT NULL AND v_caller_college <> '' THEN
                NEW.college_id := v_caller_college;
            ELSE
                NEW.college_id := NULL;
            END IF;
        END IF;
    END IF;

    -- Non-admin publisher must match caller profile college
    IF v_caller_role <> 'admin' THEN
        IF v_caller_college IS NOT NULL AND v_caller_college <> '' THEN
            IF NEW.college_id IS NULL OR NEW.college_id = '' OR NEW.college_id = 'all' THEN
                -- If global circular, allow 'all'; if classroom notice, force caller college
                IF NEW.classroom_id IS NULL AND NEW.subject_id IS NULL THEN
                    NEW.college_id := 'all';
                ELSE
                    NEW.college_id := v_caller_college;
                END IF;
            ELSIF NEW.college_id <> v_caller_college THEN
                RAISE EXCEPTION 'Cannot publish announcement outside your institutional college boundary';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

/**
 * Enforce update immutability on announcements:
 * - Admins retain full management capability.
 * - Non-admin authors can ONLY edit content fields (title, content, category, priority).
 * - Modifying author_id, author_name, author_role, college_id, classroom_id,
 *   subject_id, or target_role is strictly blocked.
 */
CREATE OR REPLACE FUNCTION public.announcements_enforce_update_permissions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_role text;
BEGIN
    v_caller_role := public.current_app_role();

    -- Administrators have management update permissions
    IF v_caller_role = 'admin' THEN
        -- Even admins cannot set college_id = 'all' on classroom/subject announcements
        IF NEW.college_id = 'all' AND (NEW.classroom_id IS NOT NULL OR NEW.subject_id IS NOT NULL) THEN
            RAISE EXCEPTION 'college_id = "all" is only permitted for institution-wide announcements';
        END IF;
        RETURN NEW;
    END IF;

    -- Non-admin authors: caller must be the original author
    IF OLD.author_id IS DISTINCT FROM (SELECT auth.uid()) THEN
        RAISE EXCEPTION 'Unauthorized: Only the original author or an administrator can edit this announcement';
    END IF;

    -- Immutability checks: Prevent changing ownership, author name, role, college, scope, or audience
    IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN
        RAISE EXCEPTION 'Announcement ownership (author_id) cannot be modified';
    END IF;

    IF NEW.author_name IS DISTINCT FROM OLD.author_name THEN
        RAISE EXCEPTION 'Announcement author name (author_name) cannot be modified';
    END IF;

    IF NEW.author_role IS DISTINCT FROM OLD.author_role THEN
        RAISE EXCEPTION 'Announcement author_role cannot be modified';
    END IF;

    IF NEW.college_id IS DISTINCT FROM OLD.college_id THEN
        RAISE EXCEPTION 'Announcement college boundary (college_id) cannot be modified';
    END IF;

    IF NEW.classroom_id IS DISTINCT FROM OLD.classroom_id THEN
        RAISE EXCEPTION 'Announcement classroom assignment (classroom_id) cannot be modified';
    END IF;

    IF NEW.subject_id IS DISTINCT FROM OLD.subject_id THEN
        RAISE EXCEPTION 'Announcement subject assignment (subject_id) cannot be modified';
    END IF;

    IF NEW.target_role IS DISTINCT FROM OLD.target_role THEN
        RAISE EXCEPTION 'Announcement target audience (target_role) cannot be modified';
    END IF;

    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 5. RLS SELECT Policies (Strict College & Classroom Scoping)
-- ------------------------------------------------------------

-- Admin: Can view all announcements across all institutions
DROP POLICY IF EXISTS announcements_admin_select ON public.announcements;
CREATE POLICY announcements_admin_select
    ON public.announcements
    FOR SELECT
    TO authenticated
    USING (public.current_app_role() = 'admin');

-- Author: Users can inspect any announcement they personally published
DROP POLICY IF EXISTS announcements_author_select ON public.announcements;
CREATE POLICY announcements_author_select
    ON public.announcements
    FOR SELECT
    TO authenticated
    USING (author_id = (SELECT auth.uid()));

-- Class Teacher:
-- Branch 1: Institutional circulars (Global 'all' or matching user's college)
-- Branch 2: Classroom notices for assigned class (Strictly matching user's college; 'all' not allowed)
DROP POLICY IF EXISTS announcements_class_teacher_select ON public.announcements;
CREATE POLICY announcements_class_teacher_select
    ON public.announcements
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'class_teacher'
        AND (
            -- Branch 1: Global or College-specific institutional circulars
            (
                classroom_id IS NULL
                AND subject_id IS NULL
                AND target_role IN ('all', 'teachers', 'class_teachers')
                AND (
                    college_id IS NULL
                    OR college_id = 'all'
                    OR college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
                )
            )
            -- Branch 2: Classroom notices (Classroom assigned + strictly matching teacher's college)
            OR (
                classroom_id IS NOT NULL
                AND public.is_class_teacher_of(classroom_id)
                AND (
                    college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
                    OR (college_id IS NULL AND (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid())) IS NULL)
                )
            )
        )
    );

-- Subject Teacher:
-- Branch 1: Institutional circulars (Global 'all' or matching user's college)
-- Branch 2: Classroom/subject notices (Course taught + strictly matching teacher's college; 'all' not allowed)
DROP POLICY IF EXISTS announcements_subject_teacher_select ON public.announcements;
CREATE POLICY announcements_subject_teacher_select
    ON public.announcements
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'subject_teacher'
        AND (
            -- Branch 1: Global or College-specific institutional circulars
            (
                classroom_id IS NULL
                AND subject_id IS NULL
                AND target_role IN ('all', 'teachers')
                AND (
                    college_id IS NULL
                    OR college_id = 'all'
                    OR college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
                )
            )
            -- Branch 2: Course notices (Taught classroom/course + strictly matching teacher's college)
            OR (
                classroom_id IS NOT NULL
                AND (
                    college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
                    OR (college_id IS NULL AND (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid())) IS NULL)
                )
                AND (
                    (subject_id IS NULL AND public.is_subject_teacher_in_classroom(classroom_id))
                    OR (subject_id IS NOT NULL AND public.is_subject_teacher_of(classroom_id, subject_id))
                )
            )
        )
    );

-- Student:
-- Branch 1: Institutional circulars (Global 'all' or matching user's college)
-- Branch 2: Enrolled classroom notices (Enrolled classroom + strictly matching student's college; 'all' not allowed)
DROP POLICY IF EXISTS announcements_student_select ON public.announcements;
CREATE POLICY announcements_student_select
    ON public.announcements
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'student'
        AND (
            -- Branch 1: Global or College-specific institutional circulars
            (
                classroom_id IS NULL
                AND subject_id IS NULL
                AND target_role IN ('all', 'students')
                AND (
                    college_id IS NULL
                    OR college_id = 'all'
                    OR college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
                )
            )
            -- Branch 2: Enrolled classroom notices (Actively enrolled + strictly matching student's college)
            OR (
                classroom_id IS NOT NULL
                AND target_role IN ('all', 'students')
                AND public.is_student_enrolled(classroom_id, (SELECT auth.uid()))
                AND (
                    college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
                    OR (college_id IS NULL AND (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid())) IS NULL)
                )
            )
        )
    );

-- ------------------------------------------------------------
-- 6. RLS INSERT Policies (Publishing Boundaries)
-- ------------------------------------------------------------

-- Admin: Can publish institution-wide or targeted circulars
DROP POLICY IF EXISTS announcements_admin_insert ON public.announcements;
CREATE POLICY announcements_admin_insert
    ON public.announcements
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() = 'admin'
        AND (author_id IS NULL OR author_id = (SELECT auth.uid()))
        AND (college_id IS NULL OR college_id <> 'all' OR (classroom_id IS NULL AND subject_id IS NULL))
        AND (
            classroom_id IS NULL
            OR subject_id IS NULL
            OR EXISTS (
                SELECT 1
                FROM public.subject_teacher_assignments AS sta
                WHERE sta.classroom_id = announcements.classroom_id
                  AND sta.subject_id = announcements.subject_id
            )
        )
    );

-- Class Teacher: Strictly within assigned classroom and teacher's college
DROP POLICY IF EXISTS announcements_class_teacher_insert ON public.announcements;
CREATE POLICY announcements_class_teacher_insert
    ON public.announcements
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() = 'class_teacher'
        AND author_id = (SELECT auth.uid())
        AND author_role = 'class_teacher'
        AND classroom_id IS NOT NULL
        AND public.is_class_teacher_of(classroom_id)
        AND (college_id IS NULL OR college_id <> 'all')
        AND (
            college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
            OR (college_id IS NULL AND (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid())) IS NULL)
        )
        AND (
            subject_id IS NULL
            OR EXISTS (
                SELECT 1
                FROM public.subject_teacher_assignments AS sta
                WHERE sta.classroom_id = announcements.classroom_id
                  AND sta.subject_id = announcements.subject_id
            )
        )
    );

-- Subject Teacher: Strictly within assigned classroom/subject and teacher's college
DROP POLICY IF EXISTS announcements_subject_teacher_insert ON public.announcements;
CREATE POLICY announcements_subject_teacher_insert
    ON public.announcements
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() = 'subject_teacher'
        AND author_id = (SELECT auth.uid())
        AND author_role IN ('subject_teacher', 'teacher')
        AND classroom_id IS NOT NULL
        AND subject_id IS NOT NULL
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND (college_id IS NULL OR college_id <> 'all')
        AND (
            college_id = (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()))
            OR (college_id IS NULL AND (SELECT p.college FROM public.profiles AS p WHERE p.id = (SELECT auth.uid())) IS NULL)
        )
        AND EXISTS (
            SELECT 1
            FROM public.subject_teacher_assignments AS sta
            WHERE sta.classroom_id = announcements.classroom_id
              AND sta.subject_id = announcements.subject_id
        )
    );

-- ------------------------------------------------------------
-- 7. RLS UPDATE Policies (Content Edits Only for Non-Admins)
-- ------------------------------------------------------------

-- Admin: Can edit any announcement without restriction
DROP POLICY IF EXISTS announcements_admin_update ON public.announcements;
CREATE POLICY announcements_admin_update
    ON public.announcements
    FOR UPDATE
    TO authenticated
    USING (public.current_app_role() = 'admin')
    WITH CHECK (public.current_app_role() = 'admin');

-- Author: Permitted authors can edit their own announcements (immutability enforced via trigger)
DROP POLICY IF EXISTS announcements_author_update ON public.announcements;
CREATE POLICY announcements_author_update
    ON public.announcements
    FOR UPDATE
    TO authenticated
    USING (
        public.current_app_role() IN ('class_teacher', 'subject_teacher')
        AND author_id = (SELECT auth.uid())
    )
    WITH CHECK (
        author_id = (SELECT auth.uid())
        AND author_role IN ('class_teacher', 'subject_teacher', 'teacher')
    );

-- ------------------------------------------------------------
-- 8. RLS DELETE Policies
-- ------------------------------------------------------------

-- Admin: Can delete any announcement
DROP POLICY IF EXISTS announcements_admin_delete ON public.announcements;
CREATE POLICY announcements_admin_delete
    ON public.announcements
    FOR DELETE
    TO authenticated
    USING (public.current_app_role() = 'admin');

-- Author: Authors can delete announcements they created
DROP POLICY IF EXISTS announcements_author_delete ON public.announcements;
CREATE POLICY announcements_author_delete
    ON public.announcements
    FOR DELETE
    TO authenticated
    USING (
        public.current_app_role() IN ('class_teacher', 'subject_teacher')
        AND author_id = (SELECT auth.uid())
    );

-- ------------------------------------------------------------
-- 9. Triggers: Timestamp, Insert Validation & Update Protection
-- ------------------------------------------------------------

-- A. Auto-update timestamp
DROP TRIGGER IF EXISTS announcements_set_updated_at ON public.announcements;
CREATE TRIGGER announcements_set_updated_at
    BEFORE UPDATE ON public.announcements
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- B. Validate insert boundaries, roles, scopes and college
DROP TRIGGER IF EXISTS announcements_validate_insert_trigger ON public.announcements;
CREATE TRIGGER announcements_validate_insert_trigger
    BEFORE INSERT ON public.announcements
    FOR EACH ROW
    EXECUTE FUNCTION public.announcements_validate_insert();

-- C. Enforce non-admin update immutability
DROP TRIGGER IF EXISTS announcements_enforce_update_permissions_trigger ON public.announcements;
CREATE TRIGGER announcements_enforce_update_permissions_trigger
    BEFORE UPDATE ON public.announcements
    FOR EACH ROW
    EXECUTE FUNCTION public.announcements_enforce_update_permissions();

-- ------------------------------------------------------------
-- 10. Permissions & Role Grants
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.announcements_validate_insert() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.announcements_validate_insert() TO authenticated;

REVOKE ALL ON FUNCTION public.announcements_enforce_update_permissions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.announcements_enforce_update_permissions() TO authenticated;

REVOKE ALL ON public.announcements FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

COMMIT;
