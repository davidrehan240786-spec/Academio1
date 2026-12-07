-- ============================================================
-- Migration 042: Fix respond_and_apply_correction_request RPC
--
-- Fixes:
-- 1. Aligns parameter name `p_apply_ledger` with frontend RPC call in
--    `src/lib/supabase/api.ts` (previously `p_apply_to_ledger` caused 404).
-- 2. Aligns attendance_records upsert with actual schema columns
--    (`date_attended`, `present`, `recorded_by`) and unique constraint.
-- 3. Applies approved `ia_marks` corrections atomically into `public.ia_marks`.
-- ============================================================

BEGIN;

DROP FUNCTION IF EXISTS public.respond_and_apply_correction_request(uuid, text, text, boolean);

CREATE OR REPLACE FUNCTION public.respond_and_apply_correction_request(
    p_request_id   uuid,
    p_decision     text,
    p_note         text,
    p_apply_ledger boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id      uuid;
    v_request        public.correction_requests%ROWTYPE;
    v_parsed_date    date;
    v_is_present     boolean;
    v_ia_number      integer;
    v_marks_obtained numeric(7,2);
    v_max_marks      numeric(7,2);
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

    -- Authorization: Subject Teacher of this classroom & subject, Class Teacher of this classroom, or Admin
    IF NOT (
        public.is_subject_teacher_of(v_request.classroom_id, v_request.subject_id)
        OR public.is_class_teacher_of(v_request.classroom_id)
        OR public.current_app_role() = 'admin'
    ) THEN
        RAISE EXCEPTION 'You are not authorized to adjudicate correction requests for this classroom or subject.';
    END IF;

    -- Atomically update correction request record
    UPDATE public.correction_requests
    SET status          = p_decision,
        reviewed_by     = v_caller_id,
        reviewed_at     = now(),
        resolution_note = trim(p_note)
    WHERE id = p_request_id;

    -- If approved, apply correction to the corresponding academic ledger
    IF p_decision = 'approved' AND COALESCE(p_apply_ledger, true) THEN
        IF v_request.request_type = 'attendance' THEN
            v_is_present := lower(trim(COALESCE(v_request.requested_value, ''))) IN ('present', 'p', '1', 'true');

            BEGIN
                v_parsed_date := v_request.item_reference::date;
            EXCEPTION WHEN OTHERS THEN
                v_parsed_date := CURRENT_DATE;
            END;

            INSERT INTO public.attendance_records (
                classroom_id,
                subject_id,
                date_attended,
                student_id,
                present,
                recorded_by,
                recorded_at
            )
            VALUES (
                v_request.classroom_id,
                v_request.subject_id,
                v_parsed_date,
                v_request.student_id,
                v_is_present,
                v_caller_id,
                now()
            )
            ON CONFLICT (classroom_id, subject_id, date_attended, student_id)
            DO UPDATE SET
                present     = EXCLUDED.present,
                recorded_by = EXCLUDED.recorded_by,
                recorded_at = now();

            v_ledger_updated := true;
        ELSIF v_request.request_type = 'ia_marks' THEN
            v_ia_number := COALESCE(
                NULLIF(substring(COALESCE(v_request.item_reference, '') from '([1-3])'), '')::integer,
                1
            );
            v_marks_obtained := NULLIF(
                substring(trim(COALESCE(v_request.requested_value, '')) from '^([0-9]+(\.[0-9]+)?)'),
                ''
            )::numeric(7,2);

            SELECT im.max_marks INTO v_max_marks
            FROM public.ia_marks im
            WHERE im.classroom_id = v_request.classroom_id
              AND im.subject_id   = v_request.subject_id
              AND im.ia_number    = v_ia_number
              AND im.student_id   = v_request.student_id
            LIMIT 1;

            IF v_max_marks IS NULL THEN
                SELECT sac.ia_max_marks INTO v_max_marks
                FROM public.subject_assessment_configs sac
                WHERE sac.classroom_id = v_request.classroom_id
                  AND sac.subject_id   = v_request.subject_id
                LIMIT 1;
            END IF;

            IF v_max_marks IS NULL THEN
                v_max_marks := COALESCE(
                    NULLIF(substring(trim(COALESCE(v_request.requested_value, '')) from '/\s*([0-9]+(\.[0-9]+)?)'), '')::numeric(7,2),
                    30
                );
            END IF;

            IF v_marks_obtained IS NOT NULL AND v_marks_obtained >= 0 AND v_marks_obtained <= v_max_marks THEN
                INSERT INTO public.ia_marks (
                    classroom_id,
                    subject_id,
                    ia_number,
                    max_marks,
                    student_id,
                    marks_obtained,
                    entered_by,
                    entered_at
                )
                VALUES (
                    v_request.classroom_id,
                    v_request.subject_id,
                    v_ia_number,
                    v_max_marks,
                    v_request.student_id,
                    v_marks_obtained,
                    v_caller_id,
                    now()
                )
                ON CONFLICT (classroom_id, subject_id, ia_number, student_id)
                DO UPDATE SET
                    marks_obtained = EXCLUDED.marks_obtained,
                    entered_by     = EXCLUDED.entered_by,
                    entered_at     = now();

                v_ledger_updated := true;
            END IF;
        END IF;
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
