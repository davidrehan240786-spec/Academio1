-- ============================================================================
-- Migration 045: Timetable-Linked Attendance Sessions & Multi-Period Support
--
-- Root cause:
--   public.attendance_records previously enforced
--   UNIQUE (classroom_id, subject_id, date_attended, student_id),
--   making it impossible to record multiple periods for the same subject on
--   the same date without overwriting the earlier period.
--
-- Fix:
--   1. Create public.attendance_sessions linked to public.timetables(id).
--   2. Backfill one attendance_sessions row per historical
--      (classroom_id, subject_id, date_attended, period_number) group so all
--      historical attendance_records are preserved and linked to session_id.
--   3. Replace the old per-day unique constraint on attendance_records with
--      UNIQUE (session_id, student_id).
--   4. Add atomic upsert_attendance_session(...) RPC respecting RLS.
-- ============================================================================

BEGIN;

-- 1. Create public.attendance_sessions
CREATE TABLE IF NOT EXISTS public.attendance_sessions (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id      uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id        uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    timetable_slot_id uuid REFERENCES public.timetables(id) ON DELETE SET NULL,
    session_date      date NOT NULL,
    period_number     integer NOT NULL DEFAULT 1 CHECK (period_number BETWEEN 1 AND 8),
    start_time        text,
    end_time          text,
    topic             text,
    recorded_by       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uidx_attendance_sessions_date_slot
    ON public.attendance_sessions (session_date, timetable_slot_id)
    WHERE timetable_slot_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uidx_attendance_sessions_legacy_period
    ON public.attendance_sessions (classroom_id, subject_id, session_date, period_number)
    WHERE timetable_slot_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_lookup
    ON public.attendance_sessions (classroom_id, subject_id, session_date DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_slot
    ON public.attendance_sessions (timetable_slot_id)
    WHERE timetable_slot_id IS NOT NULL;

ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_sessions TO authenticated;
GRANT ALL ON public.attendance_sessions TO service_role;

DROP POLICY IF EXISTS "attendance_sessions_scoped_select" ON public.attendance_sessions;
CREATE POLICY "attendance_sessions_scoped_select"
    ON public.attendance_sessions
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
        AND (
            public.current_app_role() = 'admin'
            OR public.is_class_teacher_of(classroom_id)
            OR public.is_subject_teacher_of(classroom_id, subject_id)
            OR public.is_student_enrolled(classroom_id, (SELECT auth.uid()))
        )
    );

DROP POLICY IF EXISTS "attendance_sessions_teacher_insert" ON public.attendance_sessions;
CREATE POLICY "attendance_sessions_teacher_insert"
    ON public.attendance_sessions
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND recorded_by = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

DROP POLICY IF EXISTS "attendance_sessions_teacher_update" ON public.attendance_sessions;
CREATE POLICY "attendance_sessions_teacher_update"
    ON public.attendance_sessions
    FOR UPDATE
    TO authenticated
    USING (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    )
    WITH CHECK (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND recorded_by = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

-- 2. Extend public.attendance_records with session_id and period_number
ALTER TABLE public.attendance_records
    ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.attendance_sessions(id) ON DELETE CASCADE;

ALTER TABLE public.attendance_records
    ADD COLUMN IF NOT EXISTS period_number integer NOT NULL DEFAULT 1;

-- 3. Safely backfill historical attendance_records into attendance_sessions
INSERT INTO public.attendance_sessions (
    classroom_id,
    subject_id,
    timetable_slot_id,
    session_date,
    period_number,
    recorded_by,
    created_at,
    updated_at
)
SELECT
    ar.classroom_id,
    ar.subject_id,
    NULL::uuid,
    ar.date_attended,
    ar.period_number,
    MAX(ar.recorded_by::text)::uuid,
    MIN(ar.recorded_at),
    MAX(ar.recorded_at)
FROM public.attendance_records AS ar
WHERE ar.session_id IS NULL
GROUP BY ar.classroom_id, ar.subject_id, ar.date_attended, ar.period_number
ON CONFLICT DO NOTHING;

UPDATE public.attendance_records AS ar
SET session_id = s.id
FROM public.attendance_sessions AS s
WHERE ar.session_id IS NULL
  AND s.timetable_slot_id IS NULL
  AND s.classroom_id = ar.classroom_id
  AND s.subject_id = ar.subject_id
  AND s.session_date = ar.date_attended
  AND s.period_number = ar.period_number;

ALTER TABLE public.attendance_records
    ALTER COLUMN session_id SET NOT NULL;

-- 4. Drop legacy per-day unique constraint and enforce (session_id, student_id)
DO $$
DECLARE
    v_constraint_name text;
BEGIN
    SELECT con.conname
    INTO v_constraint_name
    FROM pg_constraint AS con
    JOIN pg_class AS rel ON rel.oid = con.conrelid
    JOIN pg_namespace AS nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'attendance_records'
      AND con.contype = 'u'
      AND array_length(con.conkey, 1) = 4
      AND EXISTS (
          SELECT 1
          FROM pg_attribute AS att
          WHERE att.attrelid = rel.oid
            AND att.attnum = ANY (con.conkey)
            AND att.attname = 'date_attended'
      )
    LIMIT 1;

    IF v_constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.attendance_records DROP CONSTRAINT %I', v_constraint_name);
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint AS con
        JOIN pg_class AS rel ON rel.oid = con.conrelid
        JOIN pg_namespace AS nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'attendance_records'
          AND con.conname = 'uq_attendance_records_session_student'
    ) THEN
        ALTER TABLE public.attendance_records
            ADD CONSTRAINT uq_attendance_records_session_student UNIQUE (session_id, student_id);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_attendance_records_session_id
    ON public.attendance_records (session_id);

CREATE INDEX IF NOT EXISTS idx_attendance_records_class_subj_date
    ON public.attendance_records (classroom_id, subject_id, date_attended DESC);

-- 5. Atomic INVOKER RPC to upsert an attendance session (respects RLS)
CREATE OR REPLACE FUNCTION public.upsert_attendance_session(
    p_classroom_id uuid,
    p_subject_id uuid,
    p_session_date date,
    p_period_number integer DEFAULT 1,
    p_timetable_slot_id uuid DEFAULT NULL,
    p_start_time text DEFAULT NULL,
    p_end_time text DEFAULT NULL,
    p_topic text DEFAULT NULL
)
RETURNS public.attendance_sessions
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_actor_id uuid := (SELECT auth.uid());
    v_row public.attendance_sessions;
BEGIN
    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to record attendance session.';
    END IF;

    IF p_timetable_slot_id IS NOT NULL THEN
        INSERT INTO public.attendance_sessions (
            classroom_id,
            subject_id,
            timetable_slot_id,
            session_date,
            period_number,
            start_time,
            end_time,
            topic,
            recorded_by
        )
        VALUES (
            p_classroom_id,
            p_subject_id,
            p_timetable_slot_id,
            p_session_date,
            COALESCE(p_period_number, 1),
            p_start_time,
            p_end_time,
            NULLIF(BTRIM(COALESCE(p_topic, '')), ''),
            v_actor_id
        )
        ON CONFLICT (session_date, timetable_slot_id)
        WHERE timetable_slot_id IS NOT NULL
        DO UPDATE SET
            period_number = EXCLUDED.period_number,
            start_time = EXCLUDED.start_time,
            end_time = EXCLUDED.end_time,
            topic = COALESCE(NULLIF(BTRIM(COALESCE(EXCLUDED.topic, '')), ''), public.attendance_sessions.topic),
            recorded_by = EXCLUDED.recorded_by,
            updated_at = now()
        RETURNING * INTO v_row;
    ELSE
        INSERT INTO public.attendance_sessions (
            classroom_id,
            subject_id,
            timetable_slot_id,
            session_date,
            period_number,
            start_time,
            end_time,
            topic,
            recorded_by
        )
        VALUES (
            p_classroom_id,
            p_subject_id,
            NULL,
            p_session_date,
            COALESCE(p_period_number, 1),
            p_start_time,
            p_end_time,
            NULLIF(BTRIM(COALESCE(p_topic, '')), ''),
            v_actor_id
        )
        ON CONFLICT (classroom_id, subject_id, session_date, period_number)
        WHERE timetable_slot_id IS NULL
        DO UPDATE SET
            start_time = EXCLUDED.start_time,
            end_time = EXCLUDED.end_time,
            topic = COALESCE(NULLIF(BTRIM(COALESCE(EXCLUDED.topic, '')), ''), public.attendance_sessions.topic),
            recorded_by = EXCLUDED.recorded_by,
            updated_at = now()
        RETURNING * INTO v_row;
    END IF;

    RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_attendance_session(uuid, uuid, date, integer, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_attendance_session(uuid, uuid, date, integer, uuid, text, text, text) TO authenticated;

COMMIT;
