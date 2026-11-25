-- ============================================================
-- Academio Database Migration
-- Version: 014
-- Description: Automated Attendance Intelligence & IA Performance Analytics
--              with server-side evaluation functions, non-duplicating
--              notification triggers for <75% warning and <65% critical shortage,
--              and IA decline performance triggers.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Helper function to check if active notification exists
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_active_notification(
    p_recipient_id uuid,
    p_type text,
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
        FROM public.notifications
        WHERE recipient_id = p_recipient_id
          AND type = p_type
          AND classroom_id = p_classroom_id
          AND (p_subject_id IS NULL OR subject_id = p_subject_id)
          AND is_read = false
    );
$$;

REVOKE ALL ON FUNCTION public.has_active_notification(uuid, text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_active_notification(uuid, text, uuid, uuid) TO authenticated;

-- ------------------------------------------------------------
-- 2. Procedure: Evaluate Student Attendance & Emit Alerts
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.evaluate_student_attendance(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_student_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_total_classes integer;
    v_attended_classes integer;
    v_pct numeric(5,2);
    v_subject_name text;
    v_subject_code text;
    v_student_college text;
    v_has_active boolean;
BEGIN
    -- 1. Calculate attended and total for this student & subject
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (WHERE present = true)
    INTO v_total_classes, v_attended_classes
    FROM public.attendance_records
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND student_id = p_student_id;

    -- Only evaluate if at least 3 classes have been conducted to prevent noisy 0/1 false alarms
    IF v_total_classes < 3 THEN
        RETURN;
    END IF;

    v_pct := ROUND((v_attended_classes::numeric / v_total_classes::numeric) * 100, 2);

    -- 2. Fetch subject metadata
    SELECT name, code INTO v_subject_name, v_subject_code
    FROM public.subjects
    WHERE id = p_subject_id;

    -- 3. Fetch student's institutional college
    SELECT college INTO v_student_college
    FROM public.profiles
    WHERE id = p_student_id;

    -- 4. Check critical shortage (< 65%)
    IF v_pct < 65.0 THEN
        SELECT public.has_active_notification(p_student_id, 'attendance_critical', p_classroom_id, p_subject_id)
        INTO v_has_active;

        IF NOT v_has_active THEN
            INSERT INTO public.notifications (
                recipient_id,
                title,
                message,
                type,
                severity,
                related_record_type,
                classroom_id,
                subject_id,
                college_id,
                is_read
            ) VALUES (
                p_student_id,
                'Critical Attendance Shortage: ' || COALESCE(v_subject_code, 'Subject'),
                'Your attendance in ' || COALESCE(v_subject_name, 'this course') || ' is ' || v_pct || '% (' || v_attended_classes || '/' || v_total_classes || ' classes). This is below the mandatory 65% university examination condonation threshold.',
                'attendance_critical',
                'critical',
                'attendance',
                p_classroom_id,
                p_subject_id,
                COALESCE(v_student_college, 'all'),
                false
            );
        END IF;

    -- 5. Check warning shortage (< 75%)
    ELSIF v_pct < 75.0 THEN
        SELECT public.has_active_notification(p_student_id, 'attendance_warning', p_classroom_id, p_subject_id)
        INTO v_has_active;

        IF NOT v_has_active THEN
            INSERT INTO public.notifications (
                recipient_id,
                title,
                message,
                type,
                severity,
                related_record_type,
                classroom_id,
                subject_id,
                college_id,
                is_read
            ) VALUES (
                p_student_id,
                'Attendance Warning: ' || COALESCE(v_subject_code, 'Subject'),
                'Your current attendance in ' || COALESCE(v_subject_name, 'this course') || ' is ' || v_pct || '% (' || v_attended_classes || '/' || v_total_classes || ' classes). You must attend upcoming sessions to stay above the 75% minimum VTU eligibility threshold.',
                'attendance_warning',
                'high',
                'attendance',
                p_classroom_id,
                p_subject_id,
                COALESCE(v_student_college, 'all'),
                false
            );
        END IF;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_student_attendance(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.evaluate_student_attendance(uuid, uuid, uuid) TO authenticated;


-- ------------------------------------------------------------
-- 3. Trigger on attendance_records (Runs after insert/update)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_evaluate_attendance_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM public.evaluate_student_attendance(NEW.classroom_id, NEW.subject_id, NEW.student_id);
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_evaluate_attendance_record() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.trg_evaluate_attendance_record() TO authenticated;

DROP TRIGGER IF EXISTS on_attendance_record_changed ON public.attendance_records;
CREATE TRIGGER on_attendance_record_changed
    AFTER INSERT OR UPDATE ON public.attendance_records
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_evaluate_attendance_record();


-- ------------------------------------------------------------
-- 4. Procedure & Trigger: Evaluate IA Marks Performance Decline
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.evaluate_student_ia_performance(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_student_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_ia1_marks numeric(7,2);
    v_ia1_max numeric(7,2);
    v_ia2_marks numeric(7,2);
    v_ia2_max numeric(7,2);
    v_ia1_pct numeric(5,2);
    v_ia2_pct numeric(5,2);
    v_subject_name text;
    v_subject_code text;
    v_student_college text;
    v_has_active boolean;
BEGIN
    -- Fetch IA 1 marks
    SELECT marks_obtained, max_marks INTO v_ia1_marks, v_ia1_max
    FROM public.ia_marks
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND student_id = p_student_id
      AND ia_number = 1;

    -- Fetch IA 2 marks
    SELECT marks_obtained, max_marks INTO v_ia2_marks, v_ia2_max
    FROM public.ia_marks
    WHERE classroom_id = p_classroom_id
      AND subject_id = p_subject_id
      AND student_id = p_student_id
      AND ia_number = 2;

    -- Only evaluate if both IA1 and IA2 are present
    IF v_ia1_marks IS NULL OR v_ia2_marks IS NULL OR v_ia1_max <= 0 OR v_ia2_max <= 0 THEN
        RETURN;
    END IF;

    v_ia1_pct := ROUND((v_ia1_marks / v_ia1_max) * 100, 2);
    v_ia2_pct := ROUND((v_ia2_marks / v_ia2_max) * 100, 2);

    -- Flag performance decline if score dropped by more than 15% OR if IA2 is below passing (40%)
    IF (v_ia1_pct - v_ia2_pct >= 15.0) OR (v_ia2_pct < 40.0 AND v_ia1_pct >= 40.0) THEN
        SELECT public.has_active_notification(p_student_id, 'ia_decline', p_classroom_id, p_subject_id)
        INTO v_has_active;

        IF NOT v_has_active THEN
            SELECT name, code INTO v_subject_name, v_subject_code
            FROM public.subjects
            WHERE id = p_subject_id;

            SELECT college INTO v_student_college
            FROM public.profiles
            WHERE id = p_student_id;

            INSERT INTO public.notifications (
                recipient_id,
                title,
                message,
                type,
                severity,
                related_record_type,
                classroom_id,
                subject_id,
                college_id,
                is_read
            ) VALUES (
                p_student_id,
                'Internal Assessment Performance Decline: ' || COALESCE(v_subject_code, 'Subject'),
                'Your score in ' || COALESCE(v_subject_name, 'Course') || ' declined from IA-1 (' || v_ia1_pct || '%) to IA-2 (' || v_ia2_pct || '%). Please consult your course instructor for academic guidance and remediation before final CIE computation.',
                'ia_decline',
                'high',
                'ia_marks',
                p_classroom_id,
                p_subject_id,
                COALESCE(v_student_college, 'all'),
                false
            );
        END IF;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_student_ia_performance(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.evaluate_student_ia_performance(uuid, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_evaluate_ia_mark_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM public.evaluate_student_ia_performance(NEW.classroom_id, NEW.subject_id, NEW.student_id);
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_evaluate_ia_mark_record() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.trg_evaluate_ia_mark_record() TO authenticated;

DROP TRIGGER IF EXISTS on_ia_mark_record_changed ON public.ia_marks;
CREATE TRIGGER on_ia_mark_record_changed
    AFTER INSERT OR UPDATE ON public.ia_marks
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_evaluate_ia_mark_record();

COMMIT;
