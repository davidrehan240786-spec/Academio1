-- ============================================================
-- Academio Database Migration
-- Version: 024
-- Description: Harden public.respond_to_join_request() with strict
--              active class_teacher role check, college tenant isolation,
--              active classroom check, and active same-college student check.
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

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
    v_classroom public.classrooms%ROWTYPE;
    v_student public.profiles%ROWTYPE;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF COALESCE(public.current_app_role(), '') <> 'class_teacher' THEN
        RAISE EXCEPTION 'Only active Class Teachers can respond to join requests';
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

    SELECT *
      INTO v_classroom
    FROM public.classrooms AS c
    WHERE c.id = v_request.classroom_id;

    IF NOT FOUND OR v_classroom.status <> 'active' THEN
        RAISE EXCEPTION 'Target classroom is not active';
    END IF;

    IF NOT public.is_authorized_for_college(v_classroom.college_id) THEN
        RAISE EXCEPTION 'Access denied. Classroom belongs to another college tenant';
    END IF;

    IF NOT public.is_class_teacher_of(v_request.classroom_id) THEN
        RAISE EXCEPTION 'You are not assigned to this classroom';
    END IF;

    IF v_request.status <> 'pending' THEN
        RAISE EXCEPTION 'This request has already been processed';
    END IF;

    IF p_decision = 'approved' THEN
        SELECT *
          INTO v_student
        FROM public.profiles AS p
        WHERE p.id = v_request.student_id;

        IF NOT FOUND OR v_student.role <> 'student' OR v_student.status <> 'active' THEN
            RAISE EXCEPTION 'Only active student accounts can be enrolled via join requests';
        END IF;

        IF v_student.college IS DISTINCT FROM v_classroom.college_id THEN
            RAISE EXCEPTION 'Access denied. Student belongs to a different college tenant';
        END IF;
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

REVOKE ALL ON FUNCTION public.respond_to_join_request(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_join_request(uuid, text) TO authenticated;

COMMIT;
