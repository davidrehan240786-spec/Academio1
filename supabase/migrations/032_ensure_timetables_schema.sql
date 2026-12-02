-- ============================================================================
-- Migration 032: Ensure public.timetables Exists & Reload PostgREST Schema Cache
-- Idempotently guarantees public.timetables, its indexes, RLS policies,
-- grants, and forces PostgREST to reload its schema cache.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.timetables (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id  uuid NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    subject_id    uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    teacher_id    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    day_of_week   text NOT NULL CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday')),
    period_number integer NOT NULL CHECK (period_number BETWEEN 1 AND 8),
    start_time    text NOT NULL,
    end_time      text NOT NULL,
    room_number   text,
    college_id    text DEFAULT 'col-1',
    created_at    timestamptz DEFAULT now(),
    updated_at    timestamptz DEFAULT now(),
    CONSTRAINT uq_classroom_day_period UNIQUE (classroom_id, day_of_week, period_number)
);

CREATE INDEX IF NOT EXISTS idx_timetables_classroom ON public.timetables(classroom_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_timetables_teacher ON public.timetables(teacher_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_timetables_college ON public.timetables(college_id);

ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetables TO authenticated;
GRANT ALL ON public.timetables TO service_role;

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

COMMIT;

-- Reload PostgREST schema cache so /rest/v1/timetables is immediately exposed
NOTIFY pgrst, 'reload schema';
