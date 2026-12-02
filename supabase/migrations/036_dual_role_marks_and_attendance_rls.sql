-- ============================================================================
-- Migration 036: Dual-Role Class Teacher RLS for IA Marks, Attendance & Assignment Marks
--
-- Root cause:
--   Migration 001 restricted INSERT and UPDATE policies on ia_marks,
--   attendance_records, and assignment_marks to current_app_role() = 'subject_teacher'.
--   Migration 030 enabled dual-role Class Teachers on subject_teacher_assignments
--   and assignments, but did not update ia_marks / attendance_records / assignment_marks.
--   As a result, a Class Teacher with an accepted subject allocation received
--   403 Forbidden (RLS violation) on upsert/insert.
--
-- Fix:
--   Allow both 'subject_teacher' and 'class_teacher' on INSERT/UPDATE strictly
--   when they hold an accepted allocation in public.subject_teacher_assignments
--   (enforced by public.is_subject_teacher_of(classroom_id, subject_id)),
--   the student is enrolled, entered_by/recorded_by matches auth.uid(), and
--   the classroom belongs to the caller's authorized college tenant.
-- ============================================================================

BEGIN;

-- =========================================================================
-- 1. IA Marks (ia_marks)
-- =========================================================================
DROP POLICY IF EXISTS ia_marks_subject_teacher_insert ON public.ia_marks;
CREATE POLICY ia_marks_subject_teacher_insert
    ON public.ia_marks
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND entered_by = (SELECT auth.uid())
        AND public.is_student_enrolled(classroom_id, student_id)
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

DROP POLICY IF EXISTS ia_marks_subject_teacher_update ON public.ia_marks;
CREATE POLICY ia_marks_subject_teacher_update
    ON public.ia_marks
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
        AND entered_by = (SELECT auth.uid())
        AND public.is_student_enrolled(classroom_id, student_id)
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

-- =========================================================================
-- 2. Attendance Records (attendance_records)
-- =========================================================================
DROP POLICY IF EXISTS attendance_subject_teacher_insert ON public.attendance_records;
CREATE POLICY attendance_subject_teacher_insert
    ON public.attendance_records
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND recorded_by = (SELECT auth.uid())
        AND public.is_student_enrolled(classroom_id, student_id)
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

DROP POLICY IF EXISTS attendance_subject_teacher_update ON public.attendance_records;
CREATE POLICY attendance_subject_teacher_update
    ON public.attendance_records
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
        AND public.is_student_enrolled(classroom_id, student_id)
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

-- =========================================================================
-- 3. Assignment Marks (assignment_marks)
-- =========================================================================
DROP POLICY IF EXISTS assignment_marks_subject_teacher_insert ON public.assignment_marks;
CREATE POLICY assignment_marks_subject_teacher_insert
    ON public.assignment_marks
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.current_app_role() IN ('subject_teacher', 'class_teacher')
        AND public.is_subject_teacher_of(classroom_id, subject_id)
        AND entered_by = (SELECT auth.uid())
        AND public.is_student_enrolled(classroom_id, student_id)
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

DROP POLICY IF EXISTS assignment_marks_subject_teacher_update ON public.assignment_marks;
CREATE POLICY assignment_marks_subject_teacher_update
    ON public.assignment_marks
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
        AND entered_by = (SELECT auth.uid())
        AND public.is_student_enrolled(classroom_id, student_id)
        AND EXISTS (
            SELECT 1 FROM public.classrooms AS c
            WHERE c.id = classroom_id
              AND public.is_authorized_for_college(c.college_id)
        )
    );

COMMIT;
