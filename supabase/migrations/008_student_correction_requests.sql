-- ============================================================
-- Academio Database Migration
-- Version: 008
-- Description: Student academic correction requests (disputes) table,
--              status lifecycle RPC, indexes, and scoped RLS policies.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Create public.correction_requests table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.correction_requests (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id      uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id        uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    student_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    request_type      text NOT NULL CHECK (request_type IN ('attendance', 'ia_marks', 'assignment_marks')),
    item_reference    text,
    original_value    text NOT NULL,
    requested_value   text NOT NULL,
    reason            text NOT NULL,
    status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at        timestamptz NOT NULL DEFAULT now(),
    reviewed_by       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at       timestamptz,
    resolution_note   text
);

-- ------------------------------------------------------------
-- 2. Indexes for efficient lookup
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_correction_requests_student 
    ON public.correction_requests(student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_correction_requests_classroom_subject 
    ON public.correction_requests(classroom_id, subject_id, status);

CREATE INDEX IF NOT EXISTS idx_correction_requests_classroom 
    ON public.correction_requests(classroom_id);

-- ------------------------------------------------------------
-- 3. Grants for authenticated and service_role
-- ------------------------------------------------------------
GRANT SELECT, INSERT ON public.correction_requests TO authenticated;
GRANT ALL ON public.correction_requests TO service_role;

-- ------------------------------------------------------------
-- 4. Enable Row Level Security (RLS)
-- ------------------------------------------------------------
ALTER TABLE public.correction_requests ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 5. Helper Policy: Allow enrolled students to view subject assignments
--    in their classrooms so they can select valid subjects.
-- ------------------------------------------------------------
CREATE POLICY "subject_teacher_assignments_enrolled_student_read"
    ON public.subject_teacher_assignments
    FOR SELECT
    TO authenticated
    USING (public.is_student_enrolled(classroom_id, (SELECT auth.uid())));

-- ------------------------------------------------------------
-- 6. RLS Policies on public.correction_requests
-- ------------------------------------------------------------

-- SELECT Policies:
-- a) Students can view only their own correction requests
CREATE POLICY "correction_requests_student_select"
    ON public.correction_requests
    FOR SELECT
    TO authenticated
    USING (student_id = (SELECT auth.uid()));

-- b) Subject Teachers can view requests for classrooms and subjects they teach
CREATE POLICY "correction_requests_subject_teacher_select"
    ON public.correction_requests
    FOR SELECT
    TO authenticated
    USING (public.is_subject_teacher_of(classroom_id, subject_id));

-- c) Class Teachers can view requests for their assigned classrooms
CREATE POLICY "correction_requests_class_teacher_select"
    ON public.correction_requests
    FOR SELECT
    TO authenticated
    USING (public.is_class_teacher_of(classroom_id));

-- d) Admins can view all requests
CREATE POLICY "correction_requests_admin_select"
    ON public.correction_requests
    FOR SELECT
    TO authenticated
    USING (public.current_app_role() = 'admin');

-- INSERT Policy:
-- Safeguards:
-- 1. Must have app role 'student'.
-- 2. Must be the authenticated student inserting for themselves.
-- 3. Must be enrolled in the target classroom.
-- 4. The subject must belong to the selected classroom (validated via subject_teacher_assignments).
-- 5. Status must be 'pending', and review fields must be NULL.
CREATE POLICY "correction_requests_student_insert"
    ON public.correction_requests
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() = 'student'
        AND student_id = (SELECT auth.uid())
        AND public.is_student_enrolled(classroom_id, (SELECT auth.uid()))
        AND EXISTS (
            SELECT 1
            FROM public.subject_teacher_assignments AS sta
            WHERE sta.classroom_id = correction_requests.classroom_id
              AND sta.subject_id = correction_requests.subject_id
        )
        AND status = 'pending'
        AND reviewed_by IS NULL
        AND reviewed_at IS NULL
        AND resolution_note IS NULL
    );

-- Safeguard 3: Prevent students from editing or deleting submitted requests.
-- Direct client-side UPDATE and DELETE are disallowed for students and teachers.
-- All resolutions proceed strictly via respond_to_correction_request RPC.
-- Admins retain emergency administrative maintenance capability.
CREATE POLICY "correction_requests_admin_update"
    ON public.correction_requests
    FOR UPDATE
    TO authenticated
    USING (public.current_app_role() = 'admin')
    WITH CHECK (public.current_app_role() = 'admin');

CREATE POLICY "correction_requests_admin_delete"
    ON public.correction_requests
    FOR DELETE
    TO authenticated
    USING (public.current_app_role() = 'admin');

-- ------------------------------------------------------------
-- 7. RPC: respond_to_correction_request
-- Safeguards:
-- - Requires authentication.
-- - Decision must be 'approved' or 'rejected'.
-- - Safeguard 2: Requires a non-empty resolution note.
-- - Safeguard 4: Prevents processing an already resolved request.
-- - Authorization: Caller must be assigned Subject Teacher of that classroom & subject (or Admin).
-- - Safeguard 5: Approval records the decision only; does NOT automatically modify attendance or marks.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.respond_to_correction_request(
    p_request_id uuid,
    p_decision   text,
    p_note       text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_request public.correction_requests%ROWTYPE;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected';
    END IF;

    -- Safeguard 2: Require a non-empty resolution note
    IF p_note IS NULL OR trim(p_note) = '' THEN
        RAISE EXCEPTION 'A non-empty resolution note is required';
    END IF;

    SELECT *
      INTO v_request
      FROM public.correction_requests
     WHERE id = p_request_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Correction request not found';
    END IF;

    -- Safeguard 4: Prevent processing an already resolved request
    IF v_request.status <> 'pending' THEN
        RAISE EXCEPTION 'This correction request has already been processed (current status: %)', v_request.status;
    END IF;

    -- Caller authorization check: must be assigned Subject Teacher of this course or Admin
    IF NOT (public.is_subject_teacher_of(v_request.classroom_id, v_request.subject_id)
            OR public.current_app_role() = 'admin') THEN
        RAISE EXCEPTION 'You are not authorized to adjudicate correction requests for this subject';
    END IF;

    -- Safeguard 5: Update decision record only (does not mutate attendance or marks)
    UPDATE public.correction_requests
       SET status = p_decision,
           reviewed_by = (SELECT auth.uid()),
           reviewed_at = now(),
           resolution_note = trim(p_note)
     WHERE id = p_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_correction_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_correction_request(uuid, text, text) TO authenticated;

COMMIT;

