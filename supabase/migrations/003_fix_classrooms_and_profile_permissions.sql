-- ============================================================
-- Academio Database Migration
-- Version: 003
-- Description: Fix classrooms_public view permissions and ensure
--              authenticated and anon role access is correctly configured
--              without disabling or weakening Row Level Security (RLS).
-- Target: Supabase Cloud / PostgreSQL 15+
-- ============================================================

BEGIN;

-- 1. Ensure schema usage for anon and authenticated roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. Recreate classrooms_public with security_invoker = false.
-- This ensures the view executes with the privileges of its owner (postgres),
-- securely filtering for active classrooms and exposing only safe columns
-- (id, name, semester, section, academic_year, status, created_at, updated_at)
-- without exposing the private join_code column or triggering underlying
-- table-level permission errors in PostgREST.
CREATE OR REPLACE VIEW public.classrooms_public
WITH (security_invoker = false)
AS
SELECT id, name, semester, section, academic_year, status, created_at, updated_at
FROM public.classrooms
WHERE status = 'active';

-- 3. Grant SELECT on classrooms_public to both anon and authenticated roles.
-- Safe columns can be inspected without requiring direct access to classrooms.join_code.
GRANT SELECT ON public.classrooms_public TO anon, authenticated;

-- 4. Ensure profiles permissions for authenticated users
GRANT SELECT, UPDATE ON public.profiles TO authenticated;

-- 5. Ensure execution privileges on trusted helper functions for authenticated users
GRANT EXECUTE ON FUNCTION public.current_app_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_class_teacher_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_teacher_of(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_teacher_in_classroom(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_student_enrolled(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_classroom_join(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_join_request(uuid, text) TO authenticated;

COMMIT;

