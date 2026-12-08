-- ============================================================================
-- Academio Database Migration
-- Version: 050
-- Description: Fix PostgreSQL 42P17 infinite recursion in RLS policy
--              classrooms_select_tenant on public.classrooms.
--              Root cause: Migration 048 added a direct invoker-mode EXISTS
--              subquery against public.subject_teacher_assignment_requests
--              inside classrooms_select_tenant, which triggered star_admin_all
--              on subject_teacher_assignment_requests -> querying
--              public.classrooms -> infinite recursion.
--              Fix: Encapsulate the pending teaching-request check inside a
--              SECURITY DEFINER helper (SET search_path = '') matching
--              is_subject_teacher_in_classroom(), is_class_teacher_of(), and
--              is_student_enrolled(), preserving all role and college-tenant
--              isolation rules.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.has_pending_teaching_request_in_classroom(
    p_classroom_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.subject_teacher_assignment_requests AS r
        JOIN public.profiles AS p ON p.id = r.teacher_id
        WHERE r.classroom_id = p_classroom_id
          AND r.teacher_id = (SELECT auth.uid())
          AND r.status = 'pending'
          AND p.status = 'active'
    );
$$;

REVOKE ALL ON FUNCTION public.has_pending_teaching_request_in_classroom(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_pending_teaching_request_in_classroom(uuid) TO authenticated;

DROP POLICY IF EXISTS classrooms_select_tenant ON public.classrooms;
CREATE POLICY classrooms_select_tenant
ON public.classrooms FOR SELECT
TO authenticated
USING (
    public.is_authorized_for_college(college_id)
    AND (
        public.current_app_role() = 'admin'
        OR public.is_class_teacher_of(id)
        OR public.is_subject_teacher_in_classroom(id)
        OR (
            public.current_app_role() IN ('subject_teacher', 'class_teacher')
            AND public.has_pending_teaching_request_in_classroom(id)
        )
        OR (public.current_app_role() = 'student' AND public.is_student_enrolled(id))
    )
);

COMMIT;
