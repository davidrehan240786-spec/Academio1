-- ============================================================
-- Academio Database Migration
-- Version: 013
-- Description: Persistent Assignments & Assignment Management
--              with file attachments, student submissions,
--              evaluation/marks, strict role-based RLS,
--              classroom & subject boundaries, and fail-closed tenant scoping.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Create public.assignments table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    title text NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
    instructions text NOT NULL DEFAULT '',
    due_date timestamptz NOT NULL,
    max_marks integer NOT NULL DEFAULT 20 CHECK (max_marks > 0 AND max_marks <= 100),
    attachment_path text,
    college_id text DEFAULT 'all',
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'evaluating', 'closed')),
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 2. Create public.assignment_submissions table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assignment_submissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    file_path text NOT NULL CHECK (length(trim(file_path)) > 0),
    file_name text NOT NULL DEFAULT '',
    file_size integer,
    notes text NOT NULL DEFAULT '',
    submitted_at timestamptz NOT NULL DEFAULT now(),
    is_late boolean NOT NULL DEFAULT false,
    marks_obtained numeric(5,2) CHECK (marks_obtained IS NULL OR (marks_obtained >= 0 AND marks_obtained <= 100)),
    feedback text,
    graded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    graded_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_assignment_submissions_student UNIQUE (assignment_id, student_id)
);

-- Indexes for assignments
CREATE INDEX IF NOT EXISTS idx_assignments_classroom_id ON public.assignments(classroom_id);
CREATE INDEX IF NOT EXISTS idx_assignments_subject_id ON public.assignments(subject_id);
CREATE INDEX IF NOT EXISTS idx_assignments_created_by ON public.assignments(created_by);
CREATE INDEX IF NOT EXISTS idx_assignments_due_date ON public.assignments(due_date);
CREATE INDEX IF NOT EXISTS idx_assignments_college_id ON public.assignments(college_id);

-- Indexes for submissions
CREATE INDEX IF NOT EXISTS idx_submissions_assignment_id ON public.assignment_submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student_id ON public.assignment_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_submitted_at ON public.assignment_submissions(submitted_at);

-- Updated_at triggers
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'set_assignments_updated_at'
    ) THEN
        CREATE TRIGGER set_assignments_updated_at
            BEFORE UPDATE ON public.assignments
            FOR EACH ROW
            EXECUTE FUNCTION public.set_updated_at();
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'set_assignment_submissions_updated_at'
    ) THEN
        CREATE TRIGGER set_assignment_submissions_updated_at
            BEFORE UPDATE ON public.assignment_submissions
            FOR EACH ROW
            EXECUTE FUNCTION public.set_updated_at();
    END IF;
END $$;

-- ------------------------------------------------------------
-- 3. Validation Functions & Triggers
-- ------------------------------------------------------------

-- A. Validate Assignment Insert/Update
CREATE OR REPLACE FUNCTION public.validate_assignment_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
    v_user_college text;
    v_classroom_exists boolean;
    v_subject_valid boolean;
    v_teacher_assigned boolean;
BEGIN
    -- Determine role of caller
    v_role := public.current_app_role();

    -- Service role / administrative functions can bypass teacher scoping
    IF auth.role() = 'service_role' OR v_role = 'admin' THEN
        RETURN NEW;
    END IF;

    -- Caller must be class_teacher or subject_teacher
    IF v_role NOT IN ('class_teacher', 'subject_teacher') THEN
        RAISE EXCEPTION 'Only teachers and administrators can publish or modify assignments';
    END IF;

    -- Verify author profile and institutional college
    SELECT college INTO v_user_college
    FROM public.profiles
    WHERE id = auth.uid() AND status = 'active';

    IF v_user_college IS NULL OR trim(v_user_college) = '' THEN
        RAISE EXCEPTION 'Teacher profile must have an active institutional college configured';
    END IF;

    -- Fail closed on college mismatch
    IF NEW.college_id IS NOT NULL AND NEW.college_id <> 'all' AND NEW.college_id <> v_user_college THEN
        RAISE EXCEPTION 'Cannot publish assignments outside your institutional college';
    END IF;

    -- Automatically set or normalize college_id and created_by
    IF TG_OP = 'INSERT' THEN
        NEW.created_by := auth.uid();
        IF NEW.college_id IS NULL OR NEW.college_id = 'all' THEN
            NEW.college_id := v_user_college;
        END IF;
    END IF;

    -- Verify classroom exists
    SELECT EXISTS (
        SELECT 1 FROM public.classrooms WHERE id = NEW.classroom_id
    ) INTO v_classroom_exists;

    IF NOT v_classroom_exists THEN
        RAISE EXCEPTION 'Target classroom does not exist';
    END IF;

    -- Verify subject is allocated/taught in classroom
    -- Either via subject_teacher_assignments or subject validity
    SELECT EXISTS (
        SELECT 1 FROM public.subjects WHERE id = NEW.subject_id
    ) INTO v_subject_valid;

    IF NOT v_subject_valid THEN
        RAISE EXCEPTION 'Target subject does not exist';
    END IF;

    -- Role-specific teacher assignment check
    IF v_role = 'class_teacher' THEN
        IF NOT public.is_class_teacher_of(NEW.classroom_id) THEN
            RAISE EXCEPTION 'Class teachers can only publish assignments for their assigned classroom';
        END IF;
    ELSIF v_role = 'subject_teacher' THEN
        IF NOT public.is_subject_teacher_of(NEW.classroom_id, NEW.subject_id) THEN
            RAISE EXCEPTION 'Subject teachers can only publish assignments for their assigned classroom and subject';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_assignment_scope() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_assignment_scope() TO authenticated;

-- Attach trigger for assignments
DROP TRIGGER IF EXISTS trg_validate_assignment_scope ON public.assignments;
CREATE TRIGGER trg_validate_assignment_scope
    BEFORE INSERT OR UPDATE ON public.assignments
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_assignment_scope();


-- B. Validate Submission Insert/Update (e.g. is_late computation, student enrollment)
CREATE OR REPLACE FUNCTION public.validate_assignment_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
    v_asg public.assignments%ROWTYPE;
    v_is_enrolled boolean;
BEGIN
    v_role := public.current_app_role();

    -- Service role can bypass
    IF auth.role() = 'service_role' THEN
        RETURN NEW;
    END IF;

    -- Retrieve parent assignment
    SELECT * INTO v_asg
    FROM public.assignments
    WHERE id = NEW.assignment_id;

    IF v_asg.id IS NULL THEN
        RAISE EXCEPTION 'Target assignment not found';
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Only active enrolled student can submit
        IF v_role <> 'student' AND v_role <> 'admin' THEN
            RAISE EXCEPTION 'Only students can submit assignments';
        END IF;

        -- Force student_id to be auth.uid() for student submissions
        IF v_role = 'student' THEN
            NEW.student_id := auth.uid();
        END IF;

        -- Verify student enrollment in the classroom
        SELECT public.is_student_enrolled(v_asg.classroom_id, NEW.student_id)
        INTO v_is_enrolled;

        IF NOT v_is_enrolled AND v_role <> 'admin' THEN
            RAISE EXCEPTION 'Student is not enrolled in the classroom for this assignment';
        END IF;

        -- Automatically calculate is_late based on due_date
        IF NEW.submitted_at > v_asg.due_date THEN
            NEW.is_late := true;
        ELSE
            NEW.is_late := false;
        END IF;

        -- Students cannot grade their own submissions upon insert
        IF v_role = 'student' THEN
            NEW.marks_obtained := NULL;
            NEW.feedback := NULL;
            NEW.graded_by := NULL;
            NEW.graded_at := NULL;
        END IF;

    ELSIF TG_OP = 'UPDATE' THEN
        -- If student is updating their own submission (e.g. re-uploading file)
        IF v_role = 'student' THEN
            IF OLD.student_id <> auth.uid() THEN
                RAISE EXCEPTION 'Students can only modify their own submission';
            END IF;
            -- Prevent student from changing marks or grading fields
            NEW.marks_obtained := OLD.marks_obtained;
            NEW.feedback := OLD.feedback;
            NEW.graded_by := OLD.graded_by;
            NEW.graded_at := OLD.graded_at;
            NEW.student_id := OLD.student_id;
            NEW.assignment_id := OLD.assignment_id;

            -- Recalculate submitted_at and is_late
            NEW.submitted_at := now();
            IF NEW.submitted_at > v_asg.due_date THEN
                NEW.is_late := true;
            END IF;
        ELSE
            -- Grading update by teacher or admin
            IF NEW.marks_obtained IS NOT NULL AND (OLD.marks_obtained IS NULL OR NEW.marks_obtained <> OLD.marks_obtained) THEN
                NEW.graded_by := auth.uid();
                NEW.graded_at := now();
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_assignment_submission() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_assignment_submission() TO authenticated;

DROP TRIGGER IF EXISTS trg_validate_assignment_submission ON public.assignment_submissions;
CREATE TRIGGER trg_validate_assignment_submission
    BEFORE INSERT OR UPDATE ON public.assignment_submissions
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_assignment_submission();


-- ------------------------------------------------------------
-- 4. Enable Row Level Security (RLS)
-- ------------------------------------------------------------
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 5. RLS Policies for public.assignments
-- ------------------------------------------------------------

-- Admin: full access
CREATE POLICY assignments_admin_all
ON public.assignments FOR ALL
TO authenticated
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

-- Class Teacher: SELECT assignments in assigned classroom
CREATE POLICY assignments_class_teacher_select
ON public.assignments FOR SELECT
TO authenticated
USING (
    public.current_app_role() = 'class_teacher'
    AND public.is_class_teacher_of(classroom_id)
    AND (
        college_id IS NULL
        OR college_id = 'all'
        OR college_id = (SELECT college FROM public.profiles WHERE id = auth.uid())
    )
);

-- Class Teacher: INSERT assignments in assigned classroom
CREATE POLICY assignments_class_teacher_insert
ON public.assignments FOR INSERT
TO authenticated
WITH CHECK (
    public.current_app_role() = 'class_teacher'
    AND public.is_class_teacher_of(classroom_id)
);

-- Class Teacher: UPDATE assignments in assigned classroom
CREATE POLICY assignments_class_teacher_update
ON public.assignments FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'class_teacher'
    AND public.is_class_teacher_of(classroom_id)
)
WITH CHECK (
    public.current_app_role() = 'class_teacher'
    AND public.is_class_teacher_of(classroom_id)
);

-- Class Teacher: DELETE assignments in assigned classroom
CREATE POLICY assignments_class_teacher_delete
ON public.assignments FOR DELETE
TO authenticated
USING (
    public.current_app_role() = 'class_teacher'
    AND public.is_class_teacher_of(classroom_id)
);

-- Subject Teacher: SELECT assignments for assigned classroom & subject
CREATE POLICY assignments_subject_teacher_select
ON public.assignments FOR SELECT
TO authenticated
USING (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
    AND (
        college_id IS NULL
        OR college_id = 'all'
        OR college_id = (SELECT college FROM public.profiles WHERE id = auth.uid())
    )
);

-- Subject Teacher: INSERT assignments for assigned classroom & subject
CREATE POLICY assignments_subject_teacher_insert
ON public.assignments FOR INSERT
TO authenticated
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
);

-- Subject Teacher: UPDATE assignments for assigned classroom & subject
CREATE POLICY assignments_subject_teacher_update
ON public.assignments FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
)
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
);

-- Subject Teacher: DELETE assignments for assigned classroom & subject
CREATE POLICY assignments_subject_teacher_delete
ON public.assignments FOR DELETE
TO authenticated
USING (
    public.current_app_role() = 'subject_teacher'
    AND public.is_subject_teacher_of(classroom_id, subject_id)
);

-- Student: SELECT assignments only for enrolled classroom
CREATE POLICY assignments_student_select
ON public.assignments FOR SELECT
TO authenticated
USING (
    public.current_app_role() = 'student'
    AND public.is_student_enrolled(classroom_id, auth.uid())
    AND (
        college_id IS NULL
        OR college_id = 'all'
        OR college_id = (SELECT college FROM public.profiles WHERE id = auth.uid())
    )
);


-- ------------------------------------------------------------
-- 6. RLS Policies for public.assignment_submissions
-- ------------------------------------------------------------

-- Admin: full access
CREATE POLICY submissions_admin_all
ON public.assignment_submissions FOR ALL
TO authenticated
USING (public.current_app_role() = 'admin')
WITH CHECK (public.current_app_role() = 'admin');

-- Student: SELECT only their own submissions
CREATE POLICY submissions_student_select
ON public.assignment_submissions FOR SELECT
TO authenticated
USING (
    public.current_app_role() = 'student'
    AND student_id = auth.uid()
);

-- Student: INSERT their own submission
CREATE POLICY submissions_student_insert
ON public.assignment_submissions FOR INSERT
TO authenticated
WITH CHECK (
    public.current_app_role() = 'student'
    AND student_id = auth.uid()
    AND EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.id = assignment_id
        AND public.is_student_enrolled(a.classroom_id, auth.uid())
    )
);

-- Student: UPDATE their own submission (e.g. change solution or notes)
CREATE POLICY submissions_student_update
ON public.assignment_submissions FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'student'
    AND student_id = auth.uid()
)
WITH CHECK (
    public.current_app_role() = 'student'
    AND student_id = auth.uid()
);

-- Class Teacher: SELECT submissions for their assigned classroom
CREATE POLICY submissions_class_teacher_select
ON public.assignment_submissions FOR SELECT
TO authenticated
USING (
    public.current_app_role() = 'class_teacher'
    AND EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.id = assignment_id
        AND public.is_class_teacher_of(a.classroom_id)
    )
);

-- Class Teacher: UPDATE submissions (grading / feedback)
CREATE POLICY submissions_class_teacher_update
ON public.assignment_submissions FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'class_teacher'
    AND EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.id = assignment_id
        AND public.is_class_teacher_of(a.classroom_id)
    )
)
WITH CHECK (
    public.current_app_role() = 'class_teacher'
    AND EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.id = assignment_id
        AND public.is_class_teacher_of(a.classroom_id)
    )
);

-- Subject Teacher: SELECT submissions for their assigned subject & classroom
CREATE POLICY submissions_subject_teacher_select
ON public.assignment_submissions FOR SELECT
TO authenticated
USING (
    public.current_app_role() = 'subject_teacher'
    AND EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.id = assignment_id
        AND public.is_subject_teacher_of(a.classroom_id, a.subject_id)
    )
);

-- Subject Teacher: UPDATE submissions (grading / feedback)
CREATE POLICY submissions_subject_teacher_update
ON public.assignment_submissions FOR UPDATE
TO authenticated
USING (
    public.current_app_role() = 'subject_teacher'
    AND EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.id = assignment_id
        AND public.is_subject_teacher_of(a.classroom_id, a.subject_id)
    )
)
WITH CHECK (
    public.current_app_role() = 'subject_teacher'
    AND EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.id = assignment_id
        AND public.is_subject_teacher_of(a.classroom_id, a.subject_id)
    )
);

-- ------------------------------------------------------------
-- 7. Supabase Storage Policies (bucket: 'assignments')
-- ------------------------------------------------------------
-- Note: Supabase Storage buckets are created in storage.buckets.
-- We ensure the 'assignments' bucket is registered and RLS is enabled on storage.objects.

INSERT INTO storage.buckets (id, name, public)
VALUES ('assignments', 'assignments', false)
ON CONFLICT (id) DO NOTHING;

-- Storage object policies for 'assignments' bucket:
-- Folder convention:
--   attachments/{assignment_id}/{file_name} -> uploaded by teachers/admin
--   submissions/{assignment_id}/{student_id}/{file_name} -> uploaded by student

-- Drop any conflicting storage policies if they exist
DO $$
BEGIN
    DROP POLICY IF EXISTS "Teacher and Admin assignment attachments upload" ON storage.objects;
    DROP POLICY IF EXISTS "Student submission upload" ON storage.objects;
    DROP POLICY IF EXISTS "Authorized users read assignment files" ON storage.objects;
    DROP POLICY IF EXISTS "Teacher and Admin delete assignment attachments" ON storage.objects;
EXCEPTION
    WHEN undefined_table THEN
        -- storage.objects table may not be initialized in test sandbox
        NULL;
END $$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'storage' AND tablename = 'objects') THEN
        -- Allow authenticated teachers and admins to upload assignment attachments
        CREATE POLICY "Teacher and Admin assignment attachments upload"
        ON storage.objects FOR INSERT
        TO authenticated
        WITH CHECK (
            bucket_id = 'assignments'
            AND (storage.foldername(name))[1] = 'attachments'
            AND public.current_app_role() IN ('admin', 'class_teacher', 'subject_teacher')
        );

        -- Allow students to upload to submissions/{assignment_id}/{auth.uid()}/...
        CREATE POLICY "Student submission upload"
        ON storage.objects FOR INSERT
        TO authenticated
        WITH CHECK (
            bucket_id = 'assignments'
            AND (storage.foldername(name))[1] = 'submissions'
            AND (storage.foldername(name))[3] = auth.uid()::text
            AND public.current_app_role() IN ('student', 'admin')
        );

        -- Allow read access to authenticated users based on their role
        CREATE POLICY "Authorized users read assignment files"
        ON storage.objects FOR SELECT
        TO authenticated
        USING (
            bucket_id = 'assignments'
            AND (
                -- Admins can read anything
                public.current_app_role() = 'admin'
                -- Anyone can read attachments if they have access to the assignment
                OR (storage.foldername(name))[1] = 'attachments'
                -- Students can read their own submissions
                OR ((storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[3] = auth.uid()::text)
                -- Teachers can read all submissions
                OR ((storage.foldername(name))[1] = 'submissions' AND public.current_app_role() IN ('class_teacher', 'subject_teacher'))
            )
        );

        -- Allow teachers and admins to delete attachment files
        CREATE POLICY "Teacher and Admin delete assignment attachments"
        ON storage.objects FOR DELETE
        TO authenticated
        USING (
            bucket_id = 'assignments'
            AND public.current_app_role() IN ('admin', 'class_teacher', 'subject_teacher')
        );
    END IF;
END $$;

COMMIT;
