-- ============================================================
-- Academio | Supabase Cloud | Initial Database Schema
-- PostgreSQL 15+
--
-- IMPORTANT:
-- 1. Run this only in a NEW/EMPTY Academio Supabase project.
-- 2. This migration creates the core database foundation.
-- 3. User roles are stored in public.profiles and cannot be changed
--    by the account owner. Promote the first admin manually using
--    the SQL shown after this migration has been applied.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Extensions
-- ------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------
-- 2. Core tables
-- ------------------------------------------------------------

-- A profile is created automatically whenever a Supabase Auth user
-- signs up. The role always defaults to student; user metadata cannot
-- assign privileged roles.
CREATE TABLE public.profiles (
    id           uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name text NOT NULL,
    avatar_url   text,
    role         text NOT NULL DEFAULT 'student'
                 CHECK (role IN ('admin', 'class_teacher', 'subject_teacher', 'student')),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.classrooms (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name          text NOT NULL,
    semester      text NOT NULL,
    section       text NOT NULL,
    academic_year text NOT NULL,
    join_code     text NOT NULL UNIQUE,
    status        text NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'inactive')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.subjects (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name       text NOT NULL,
    code       text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.class_teacher_assignments (
    classroom_id uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    teacher_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (classroom_id, teacher_id)
);

CREATE TABLE public.subject_teacher_assignments (
    classroom_id uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id   uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    teacher_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (classroom_id, subject_id, teacher_id)
);

CREATE TABLE public.student_enrollments (
    classroom_id uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    student_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    enrolled_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (classroom_id, student_id)
);

CREATE TABLE public.join_requests (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    student_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status       text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'approved', 'rejected')),
    requested_at timestamptz NOT NULL DEFAULT now(),
    responded_at timestamptz,
    UNIQUE (classroom_id, student_id)
);

CREATE TABLE public.attendance_records (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id  uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id    uuid NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
    date_attended date NOT NULL,
    student_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    present       boolean NOT NULL,
    recorded_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    recorded_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (classroom_id, subject_id, date_attended, student_id)
);

CREATE TABLE public.ia_marks (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id   uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id     uuid NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
    ia_number      integer NOT NULL CHECK (ia_number > 0),
    max_marks      numeric(7,2) NOT NULL CHECK (max_marks > 0),
    student_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    marks_obtained numeric(7,2) NOT NULL CHECK (marks_obtained >= 0 AND marks_obtained <= max_marks),
    entered_by     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    entered_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (classroom_id, subject_id, ia_number, student_id)
);

CREATE TABLE public.assignment_marks (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id   uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id     uuid NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
    assignment_no  integer NOT NULL CHECK (assignment_no > 0),
    max_marks      numeric(7,2) NOT NULL CHECK (max_marks > 0),
    student_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    marks_obtained numeric(7,2) NOT NULL CHECK (marks_obtained >= 0 AND marks_obtained <= max_marks),
    entered_by     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    entered_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (classroom_id, subject_id, assignment_no, student_id)
);

-- ------------------------------------------------------------
-- 3. Trusted helper functions
-- ------------------------------------------------------------

-- Read the role from the protected profiles table, not from
-- user-editable metadata or an unverified custom claim.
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
        WHERE a.classroom_id = p_classroom_id
          AND a.teacher_id = (SELECT auth.uid())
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
        WHERE a.classroom_id = p_classroom_id
          AND a.subject_id = p_subject_id
          AND a.teacher_id = (SELECT auth.uid())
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
        WHERE a.classroom_id = p_classroom_id
          AND a.teacher_id = (SELECT auth.uid())
    )
$$;

CREATE OR REPLACE FUNCTION public.is_student_enrolled(
    p_classroom_id uuid,
    p_student_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.student_enrollments AS e
        WHERE e.classroom_id = p_classroom_id
          AND e.student_id = COALESCE(p_student_id, (SELECT auth.uid()))
    )
$$;

-- Allows teachers to see the names/profile details of students
-- enrolled in classrooms/subjects they are assigned to.
CREATE OR REPLACE FUNCTION public.can_view_profile(p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        p_profile_id = (SELECT auth.uid())
        OR public.current_app_role() = 'admin'
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.class_teacher_assignments AS cta
              ON cta.classroom_id = e.classroom_id
            WHERE e.student_id = p_profile_id
              AND cta.teacher_id = (SELECT auth.uid())
        )
        OR EXISTS (
            SELECT 1
            FROM public.student_enrollments AS e
            JOIN public.subject_teacher_assignments AS sta
              ON sta.classroom_id = e.classroom_id
            WHERE e.student_id = p_profile_id
              AND sta.teacher_id = (SELECT auth.uid())
        )
$$;

-- ------------------------------------------------------------
-- 4. Profile creation and role protection
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, display_name, role)
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(NEW.raw_user_meta_data ->> 'display_name', ''),
            NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
            NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
            'Student'
        ),
        'student'
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Prevent a user from changing their own role through profile updates.
-- Only an existing admin may change roles.
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF (SELECT auth.uid()) IS NOT NULL
       AND NEW.role IS DISTINCT FROM OLD.role
       AND COALESCE(public.current_app_role(), '') <> 'admin' THEN
        RAISE EXCEPTION 'Only an administrator can change account roles';
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER protect_profile_role_before_update
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER classrooms_set_updated_at
BEFORE UPDATE ON public.classrooms
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER subjects_set_updated_at
BEFORE UPDATE ON public.subjects
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------
-- 5. Secure join-request workflow (RPC functions)
-- ------------------------------------------------------------

-- Students submit a join code without receiving direct access to
-- the private join_code column. Duplicate requests are prevented.
CREATE OR REPLACE FUNCTION public.request_classroom_join(p_join_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_classroom_id uuid;
    v_request_id uuid;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF public.current_app_role() <> 'student' THEN
        RAISE EXCEPTION 'Only student accounts can request classroom access';
    END IF;

    SELECT c.id
      INTO v_classroom_id
    FROM public.classrooms AS c
    WHERE c.join_code = trim(p_join_code)
      AND c.status = 'active';

    IF v_classroom_id IS NULL THEN
        RAISE EXCEPTION 'Invalid or inactive classroom code';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.student_enrollments AS e
        WHERE e.classroom_id = v_classroom_id
          AND e.student_id = (SELECT auth.uid())
    ) THEN
        RAISE EXCEPTION 'You are already enrolled in this classroom';
    END IF;

    INSERT INTO public.join_requests (classroom_id, student_id, status)
    VALUES (v_classroom_id, (SELECT auth.uid()), 'pending')
    ON CONFLICT (classroom_id, student_id) DO NOTHING
    RETURNING id INTO v_request_id;

    IF v_request_id IS NULL THEN
        SELECT jr.id
          INTO v_request_id
        FROM public.join_requests AS jr
        WHERE jr.classroom_id = v_classroom_id
          AND jr.student_id = (SELECT auth.uid());
    END IF;

    RETURN v_request_id;
END;
$$;

-- Class Teachers can approve/reject requests only for classrooms
-- assigned to them. Approval creates the enrollment atomically.
CREATE OR REPLACE FUNCTION public.respond_to_join_request(
    p_request_id uuid,
    p_decision text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_request public.join_requests%ROWTYPE;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF public.current_app_role() <> 'class_teacher' THEN
        RAISE EXCEPTION 'Only Class Teachers can respond to join requests';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected';
    END IF;

    SELECT *
      INTO v_request
    FROM public.join_requests AS jr
    WHERE jr.id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Join request not found';
    END IF;

    IF NOT public.is_class_teacher_of(v_request.classroom_id) THEN
        RAISE EXCEPTION 'You are not assigned to this classroom';
    END IF;

    IF v_request.status <> 'pending' THEN
        RAISE EXCEPTION 'This request has already been processed';
    END IF;

    UPDATE public.join_requests
       SET status = p_decision,
           responded_at = now()
     WHERE id = p_request_id;

    IF p_decision = 'approved' THEN
        INSERT INTO public.student_enrollments (classroom_id, student_id)
        VALUES (v_request.classroom_id, v_request.student_id)
        ON CONFLICT (classroom_id, student_id) DO NOTHING;
    END IF;
END;
$$;

-- ------------------------------------------------------------
-- 6. Public classroom listing view (join_code is never exposed)
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW public.classrooms_public
WITH (security_invoker = true)
AS
SELECT id, name, semester, section, academic_year, status, created_at, updated_at
FROM public.classrooms
WHERE status = 'active';

-- ------------------------------------------------------------
-- 7. Enable Row Level Security
-- ------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ia_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_marks ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 8. RLS policies
-- ------------------------------------------------------------

-- Profiles: self/admin and relevant teachers can view; users update
-- their own basic profile. The trigger protects the role column.
CREATE POLICY profiles_select_visible
ON public.profiles FOR SELECT
USING (public.can_view_profile(id));

CREATE POLICY profiles_admin_insert
ON public.profiles FOR INSERT
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY profiles_self_or_admin_update
ON public.profiles FOR UPDATE
USING (id = (SELECT auth.uid()) OR public.current_app_role() = 'admin')
WITH CHECK (id = (SELECT auth.uid()) OR public.current_app_role() = 'admin');

CREATE POLICY profiles_admin_delete
ON public.profiles FOR DELETE
USING (public.current_app_role() = 'admin');

-- Classrooms: authenticated users may read active classroom details.
-- The join_code column is not granted to authenticated users.
CREATE POLICY classrooms_read_active
ON public.classrooms FOR SELECT
USING (
    status = 'active'
    OR public.current_app_role() = 'admin'
    OR public.is_class_teacher_of(id)
);

CREATE POLICY classrooms_admin_insert
ON public.classrooms FOR INSERT
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY classrooms_admin_update
ON public.classrooms FOR UPDATE
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY classrooms_admin_delete
ON public.classrooms FOR DELETE
USING (public.current_app_role() = 'admin');

-- Subjects: readable by authenticated users; managed by admins.
CREATE POLICY subjects_authenticated_read
ON public.subjects FOR SELECT
USING ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY subjects_admin_insert
ON public.subjects FOR INSERT
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY subjects_admin_update
ON public.subjects FOR UPDATE
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY subjects_admin_delete
ON public.subjects FOR DELETE
USING (public.current_app_role() = 'admin');

-- Class Teacher assignments.
CREATE POLICY class_teacher_assignments_admin_all
ON public.class_teacher_assignments FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY class_teacher_assignments_teacher_read
ON public.class_teacher_assignments FOR SELECT
USING (teacher_id = (SELECT auth.uid()));

-- Subject Teacher assignments.
CREATE POLICY subject_teacher_assignments_admin_all
ON public.subject_teacher_assignments FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY subject_teacher_assignments_teacher_read
ON public.subject_teacher_assignments FOR SELECT
USING (
    teacher_id = (SELECT auth.uid())
    OR public.is_class_teacher_of(classroom_id)
);

-- Student enrollments.
CREATE POLICY enrollments_admin_all
ON public.student_enrollments FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY enrollments_class_teacher_read
ON public.student_enrollments FOR SELECT
USING (public.is_class_teacher_of(classroom_id));

CREATE POLICY enrollments_subject_teacher_read
ON public.student_enrollments FOR SELECT
USING (public.is_subject_teacher_in_classroom(classroom_id));

CREATE POLICY enrollments_student_read
ON public.student_enrollments FOR SELECT
USING (student_id = (SELECT auth.uid()));

-- Join requests: students can read their own; assigned Class Teachers
-- can read requests for their classrooms. Writes go through RPC only.
CREATE POLICY join_requests_admin_all
ON public.join_requests FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY join_requests_student_read
ON public.join_requests FOR SELECT
USING (student_id = (SELECT auth.uid()));

CREATE POLICY join_requests_class_teacher_read
ON public.join_requests FOR SELECT
USING (public.is_class_teacher_of(classroom_id));

-- Attendance.
CREATE POLICY attendance_admin_all
ON public.attendance_records FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY attendance_subject_teacher_read
ON public.attendance_records FOR SELECT
USING (public.is_subject_teacher_of(classroom_id, subject_id));

CREATE POLICY attendance_subject_teacher_insert
ON public.attendance_records FOR INSERT
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND recorded_by = (SELECT auth.uid())
    AND public.is_student_enrolled(classroom_id, student_id)
);

CREATE POLICY attendance_subject_teacher_update
ON public.attendance_records FOR UPDATE
USING (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
)
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND public.is_student_enrolled(classroom_id, student_id)
);

CREATE POLICY attendance_student_read
ON public.attendance_records FOR SELECT
USING (
    student_id = (SELECT auth.uid())
    AND public.current_app_role() = 'student'
);

-- IA marks.
CREATE POLICY ia_marks_admin_all
ON public.ia_marks FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY ia_marks_subject_teacher_read
ON public.ia_marks FOR SELECT
USING (public.is_subject_teacher_of(classroom_id, subject_id));

CREATE POLICY ia_marks_subject_teacher_insert
ON public.ia_marks FOR INSERT
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND entered_by = (SELECT auth.uid())
    AND public.is_student_enrolled(classroom_id, student_id)
);

CREATE POLICY ia_marks_subject_teacher_update
ON public.ia_marks FOR UPDATE
USING (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
)
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND public.is_student_enrolled(classroom_id, student_id)
);

CREATE POLICY ia_marks_student_read
ON public.ia_marks FOR SELECT
USING (
    student_id = (SELECT auth.uid())
    AND public.current_app_role() = 'student'
);

-- Assignment marks.
CREATE POLICY assignment_marks_admin_all
ON public.assignment_marks FOR ALL
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY assignment_marks_subject_teacher_read
ON public.assignment_marks FOR SELECT
USING (public.is_subject_teacher_of(classroom_id, subject_id));

CREATE POLICY assignment_marks_subject_teacher_insert
ON public.assignment_marks FOR INSERT
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND entered_by = (SELECT auth.uid())
    AND public.is_student_enrolled(classroom_id, student_id)
);

CREATE POLICY assignment_marks_subject_teacher_update
ON public.assignment_marks FOR UPDATE
USING (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
)
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND public.is_student_enrolled(classroom_id, student_id)
);

CREATE POLICY assignment_marks_student_read
ON public.assignment_marks FOR SELECT
USING (
    student_id = (SELECT auth.uid())
    AND public.current_app_role() = 'student'
);

-- ------------------------------------------------------------
-- 9. Grants
-- ------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Profiles.
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.profiles TO service_role;

-- Classrooms: deliberately exclude join_code from client SELECT.
GRANT SELECT (id, name, semester, section, academic_year, status, created_at, updated_at)
ON public.classrooms TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.classrooms TO authenticated;
GRANT ALL ON public.classrooms TO service_role;

-- Subjects.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subjects TO authenticated;
GRANT ALL ON public.subjects TO service_role;

-- Assignment and enrollment tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.class_teacher_assignments,
    public.subject_teacher_assignments,
    public.student_enrollments,
    public.join_requests,
    public.attendance_records,
    public.ia_marks,
    public.assignment_marks
TO authenticated;

GRANT ALL ON
    public.class_teacher_assignments,
    public.subject_teacher_assignments,
    public.student_enrollments,
    public.join_requests,
    public.attendance_records,
    public.ia_marks,
    public.assignment_marks
TO service_role;

GRANT SELECT ON public.classrooms_public TO authenticated;

-- Functions used by RLS policies and the authenticated application.
REVOKE ALL ON FUNCTION public.current_app_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_class_teacher_of(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_subject_teacher_of(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_subject_teacher_in_classroom(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_student_enrolled(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_view_profile(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.request_classroom_join(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.respond_to_join_request(uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.current_app_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_class_teacher_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_teacher_of(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_teacher_in_classroom(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_student_enrolled(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_classroom_join(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_join_request(uuid, text) TO authenticated;

-- Sequence privileges are not needed: UUIDs are generated by defaults.

-- ------------------------------------------------------------
-- 10. Indexes
-- ------------------------------------------------------------
CREATE INDEX idx_classrooms_status ON public.classrooms(status);
CREATE INDEX idx_subjects_code ON public.subjects(code);
CREATE INDEX idx_cta_teacher ON public.class_teacher_assignments(teacher_id);
CREATE INDEX idx_sta_teacher_subject ON public.subject_teacher_assignments(teacher_id, subject_id);
CREATE INDEX idx_enrollments_student ON public.student_enrollments(student_id);
CREATE INDEX idx_join_requests_status ON public.join_requests(status);
CREATE INDEX idx_join_requests_classroom ON public.join_requests(classroom_id);
CREATE INDEX idx_attendance_student_date ON public.attendance_records(student_id, date_attended);
CREATE INDEX idx_attendance_class_subject_date ON public.attendance_records(classroom_id, subject_id, date_attended);
CREATE INDEX idx_ia_student ON public.ia_marks(student_id);
CREATE INDEX idx_ia_class_subject ON public.ia_marks(classroom_id, subject_id, ia_number);
CREATE INDEX idx_assignment_student ON public.assignment_marks(student_id);
CREATE INDEX idx_assignment_class_subject ON public.assignment_marks(classroom_id, subject_id, assignment_no);

-- ------------------------------------------------------------
-- 11. Function permissions for Supabase Auth trigger
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_profile_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;

COMMIT;

-- ============================================================
-- POST-MIGRATION: FIRST ADMIN SETUP
-- ============================================================
-- 1. Create/sign up your intended administrator account in Supabase Auth.
-- 2. Find that user's UUID in Authentication -> Users.
-- 3. Replace the UUID below and run this statement separately in SQL Editor:
--
-- UPDATE public.profiles
-- SET role = 'admin'
-- WHERE id = 'PASTE-AUTH-USER-UUID-HERE';
--
-- Do not expose the join_code column or service_role key in frontend code.
-- This schema is the core foundation; academic configurations, assignment
-- definitions, announcements, alerts, notifications, audit logs and reports
-- should be added in subsequent migrations as those modules are implemented.
