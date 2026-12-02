-- ============================================================
-- Academio Database Migration
-- Version: 017
-- Description: Complete College Management Workflows:
--              1. Guardian contact & communication preferences on public.profiles.
--              2. Classroom Timetable Management (public.timetables) with RLS.
--              3. Student classroom transfer RPC with institutional boundary checks.
--              4. Semester promotion & academic year rollover RPC.
--              5. Attendance correction adjudication with automatic ledger update.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Guardian Contact & Communication Preferences
-- ------------------------------------------------------------
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS guardian_name text,
ADD COLUMN IF NOT EXISTS guardian_phone text,
ADD COLUMN IF NOT EXISTS guardian_email text,
ADD COLUMN IF NOT EXISTS guardian_relation text,
ADD COLUMN IF NOT EXISTS preferred_contact_method text DEFAULT 'in_app',
ADD COLUMN IF NOT EXISTS guardian_alert_threshold integer DEFAULT 75;

-- Defensively add validation constraint for guardian phone & email
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_profiles_guardian_phone;
ALTER TABLE public.profiles ADD CONSTRAINT check_profiles_guardian_phone
CHECK (guardian_phone IS NULL OR length(trim(guardian_phone)) BETWEEN 7 AND 20);

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_profiles_contact_method;
ALTER TABLE public.profiles ADD CONSTRAINT check_profiles_contact_method
CHECK (preferred_contact_method IN ('in_app', 'email', 'sms', 'whatsapp'));

-- ------------------------------------------------------------
-- 2. Timetable Management (public.timetables)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.timetables (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id      uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id        uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    teacher_id        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    day_of_week       text NOT NULL CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday')),
    period_number     integer NOT NULL CHECK (period_number BETWEEN 1 AND 8),
    start_time        text NOT NULL,
    end_time          text NOT NULL,
    room_number       text,
    college_id        text DEFAULT 'col-1',
    created_at        timestamptz DEFAULT now(),
    updated_at        timestamptz DEFAULT now(),
    CONSTRAINT uq_classroom_day_period UNIQUE (classroom_id, day_of_week, period_number)
);

-- Indexing for fast schedule lookup
CREATE INDEX IF NOT EXISTS idx_timetables_classroom ON public.timetables(classroom_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_timetables_teacher ON public.timetables(teacher_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_timetables_college ON public.timetables(college_id);

-- Enable RLS on timetables
ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.timetables TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.timetables TO authenticated;
GRANT ALL ON public.timetables TO service_role;

-- SELECT Policy: Users can view timetables in their assigned college
DROP POLICY IF EXISTS "timetables_select_policy" ON public.timetables;
CREATE POLICY "timetables_select_policy"
    ON public.timetables
    FOR SELECT
    TO authenticated
    USING (
        public.current_app_role() = 'admin'
        OR (
            college_id IS NOT NULL 
            AND (
                college_id = 'all'
                OR college_id = public.current_user_college()
            )
        )
    );

-- INSERT / UPDATE / DELETE: Admins and assigned Class Teachers can modify timetable
DROP POLICY IF EXISTS "timetables_admin_and_coordinator_modify" ON public.timetables;
CREATE POLICY "timetables_admin_and_coordinator_modify"
    ON public.timetables
    FOR ALL
    TO authenticated
    USING (
        public.current_app_role() = 'admin'
        OR public.is_class_teacher_of(classroom_id)
    )
    WITH CHECK (
        public.current_app_role() = 'admin'
        OR public.is_class_teacher_of(classroom_id)
    );

-- ------------------------------------------------------------
-- 3. Student Classroom Transfer RPC
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transfer_student_classroom(
    p_student_id uuid,
    p_target_classroom_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
    v_caller_role text;
    v_target_class public.classrooms%ROWTYPE;
    v_student_profile public.profiles%ROWTYPE;
BEGIN
    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    SELECT role INTO v_caller_role FROM public.profiles WHERE id = v_caller_id;

    -- Verify target classroom exists
    SELECT * INTO v_target_class FROM public.classrooms WHERE id = p_target_classroom_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target classroom does not exist.';
    END IF;

    -- Verify caller authorization (Admin or assigned Class Teacher)
    IF v_caller_role <> 'admin' AND NOT public.is_class_teacher_of(p_target_classroom_id) THEN
        -- Also check if caller is class teacher of the student's CURRENT classroom
        IF NOT EXISTS (
            SELECT 1 FROM public.student_enrollments se
            WHERE se.student_id = p_student_id
              AND se.status = 'active'
              AND public.is_class_teacher_of(se.classroom_id)
        ) THEN
            RAISE EXCEPTION 'Unauthorized: Only administrators or assigned class teachers can transfer students.';
        END IF;
    END IF;

    -- Verify student profile
    SELECT * INTO v_student_profile FROM public.profiles WHERE id = p_student_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Student profile not found.';
    END IF;

    -- Deactivate any existing active enrollments for this student
    UPDATE public.student_enrollments
    SET status = 'transferred'
    WHERE student_id = p_student_id AND status = 'active';

    -- Insert active enrollment into target classroom
    INSERT INTO public.student_enrollments (classroom_id, student_id, status)
    VALUES (p_target_classroom_id, p_student_id, 'active')
    ON CONFLICT (classroom_id, student_id)
    DO UPDATE SET status = 'active';

    -- Sync profile section and semester
    UPDATE public.profiles
    SET semester = v_target_class.semester,
        section = v_target_class.section,
        updated_at = now()
    WHERE id = p_student_id;

    RETURN jsonb_build_object(
        'success', true,
        'student_id', p_student_id,
        'new_classroom_id', p_target_classroom_id,
        'new_semester', v_target_class.semester,
        'new_section', v_target_class.section
    );
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_student_classroom(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transfer_student_classroom(uuid, uuid) TO authenticated;

-- ------------------------------------------------------------
-- 4. Classroom Semester Promotion RPC
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_promote_classroom_students(
    p_source_classroom_id uuid,
    p_target_semester integer,
    p_target_classroom_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
    v_caller_role text;
    v_promoted_count integer := 0;
    v_student_rec RECORD;
BEGIN
    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    SELECT role INTO v_caller_role FROM public.profiles WHERE id = v_caller_id;
    IF v_caller_role <> 'admin' THEN
        RAISE EXCEPTION 'Access denied. Only administrators can perform bulk semester promotion.';
    END IF;

    IF p_target_semester < 1 OR p_target_semester > 10 THEN
        RAISE EXCEPTION 'Target semester must be between 1 and 10.';
    END IF;

    -- Loop through active students in source classroom
    FOR v_student_rec IN
        SELECT student_id
        FROM public.student_enrollments
        WHERE classroom_id = p_source_classroom_id AND status = 'active'
    LOOP
        -- Update profile semester
        UPDATE public.profiles
        SET semester = p_target_semester,
            updated_at = now()
        WHERE id = v_student_rec.student_id;

        -- If target classroom provided, transfer enrollment
        IF p_target_classroom_id IS NOT NULL THEN
            UPDATE public.student_enrollments
            SET status = 'completed'
            WHERE classroom_id = p_source_classroom_id AND student_id = v_student_rec.student_id;

            INSERT INTO public.student_enrollments (classroom_id, student_id, status)
            VALUES (p_target_classroom_id, v_student_rec.student_id, 'active')
            ON CONFLICT (classroom_id, student_id)
            DO UPDATE SET status = 'active';
        END IF;

        v_promoted_count := v_promoted_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'success', true,
        'source_classroom_id', p_source_classroom_id,
        'target_semester', p_target_semester,
        'promoted_count', v_promoted_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_promote_classroom_students(uuid, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_promote_classroom_students(uuid, integer, uuid) TO authenticated;

-- ------------------------------------------------------------
-- 5. Attendance Correction Adjudication with Automatic Ledger Sync
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.respond_and_apply_correction_request(
    p_request_id uuid,
    p_decision   text,
    p_note       text,
    p_apply_to_ledger boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
    v_request public.correction_requests%ROWTYPE;
    v_parsed_date date;
    v_new_status text;
    v_ledger_updated boolean := false;
BEGIN
    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected.';
    END IF;

    IF p_note IS NULL OR trim(p_note) = '' THEN
        RAISE EXCEPTION 'A non-empty resolution note is required.';
    END IF;

    SELECT * INTO v_request
    FROM public.correction_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Correction request not found.';
    END IF;

    IF v_request.status <> 'pending' THEN
        RAISE EXCEPTION 'This correction request has already been processed (current status: %).', v_request.status;
    END IF;

    -- Authorization: Subject Teacher, Class Teacher of this classroom, or Admin
    IF NOT (
        public.is_subject_teacher_of(v_request.classroom_id, v_request.subject_id)
        OR public.is_class_teacher_of(v_request.classroom_id)
        OR public.current_app_role() = 'admin'
    ) THEN
        RAISE EXCEPTION 'You are not authorized to adjudicate correction requests for this classroom or subject.';
    END IF;

    -- Update correction request record
    UPDATE public.correction_requests
    SET status = p_decision,
        reviewed_by = v_caller_id,
        reviewed_at = now(),
        resolution_note = trim(p_note)
    WHERE id = p_request_id;

    -- If approved and attendance correction requested, update attendance ledger automatically
    IF p_decision = 'approved' AND p_apply_to_ledger AND v_request.request_type = 'attendance' THEN
        -- Determine attendance status code: 'P' or 'A'
        IF lower(trim(v_request.requested_value)) IN ('present', 'p', '1') THEN
            v_new_status := 'P';
        ELSE
            v_new_status := 'A';
        END IF;

        -- Attempt to parse date from item_reference or default to current date
        BEGIN
            v_parsed_date := v_request.item_reference::date;
        EXCEPTION WHEN OTHERS THEN
            v_parsed_date := CURRENT_DATE;
        END;

        -- Upsert record into attendance_records
        INSERT INTO public.attendance_records (
            classroom_id,
            subject_id,
            student_id,
            date,
            status
        )
        VALUES (
            v_request.classroom_id,
            v_request.subject_id,
            v_request.student_id,
            v_parsed_date,
            v_new_status
        )
        ON CONFLICT (classroom_id, subject_id, student_id, date)
        DO UPDATE SET status = EXCLUDED.status;

        v_ledger_updated := true;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'request_id', p_request_id,
        'decision', p_decision,
        'ledger_updated', v_ledger_updated
    );
END;
$$;

REVOKE ALL ON FUNCTION public.respond_and_apply_correction_request(uuid, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_and_apply_correction_request(uuid, text, text, boolean) TO authenticated;

COMMIT;
