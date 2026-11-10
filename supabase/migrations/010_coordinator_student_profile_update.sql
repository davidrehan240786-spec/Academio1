BEGIN;

-- ============================================================
-- Migration 010: Coordinator Student Profile Update RPC
-- ============================================================
-- Grants active Class Teachers permission to update contact and
-- display details for active students enrolled in their assigned
-- classroom, while strictly preventing modifications to institutional
-- fields (USN, role, status, department, semester, section).
--
-- Security Enhancements:
-- 1. Class Teachers are blocked from modifying suspended/inactive students.
--    Administrators retain full access regardless of student status.
-- 2. Returns a minimal jsonb payload (id, display_name, phone, updated_at)
--    instead of exposing the full public.profiles record.
-- ============================================================

DROP FUNCTION IF EXISTS public.coordinator_update_student_profile(uuid, text, text);

CREATE OR REPLACE FUNCTION public.coordinator_update_student_profile(
    p_target_user_id uuid,
    p_phone text DEFAULT NULL,
    p_display_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_caller_id uuid;
    v_caller_profile public.profiles;
    v_target_profile public.profiles;
    v_ret_id uuid;
    v_ret_display_name text;
    v_ret_phone text;
    v_ret_updated_at timestamptz;
    v_clean_phone text;
    v_clean_name text;
BEGIN
    -- 1. Identify and authenticate caller
    v_caller_id := (SELECT auth.uid());
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Access denied. Caller is not authenticated.';
    END IF;

    -- 2. Fetch caller profile and verify active status
    SELECT * INTO v_caller_profile
    FROM public.profiles
    WHERE id = v_caller_id;

    IF v_caller_profile IS NULL OR v_caller_profile.status <> 'active' THEN
        RAISE EXCEPTION 'Access denied. Account is inactive or profile does not exist.';
    END IF;

    -- 3. Verify caller role (must be admin or class_teacher)
    IF v_caller_profile.role NOT IN ('admin', 'class_teacher') THEN
        RAISE EXCEPTION 'Access denied. Only administrators and assigned class teachers can update student profiles.';
    END IF;

    -- 4. Target profile validation
    SELECT * INTO v_target_profile
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF v_target_profile IS NULL THEN
        RAISE EXCEPTION 'Target student profile % not found.', p_target_user_id;
    END IF;

    IF v_target_profile.role <> 'student' THEN
        RAISE EXCEPTION 'Access denied. You can only update student profiles using this function.';
    END IF;

    -- 5. Status check: Class teachers cannot modify suspended or inactive student accounts.
    -- Administrators retain access regardless of student account status.
    IF v_caller_profile.role = 'class_teacher' AND v_target_profile.status <> 'active' THEN
        RAISE EXCEPTION 'Access denied. Suspended or inactive student records cannot be modified by class teachers.';
    END IF;

    -- 6. Scope enforcement: If caller is a class_teacher, verify that the student is enrolled in their assigned classroom
    IF v_caller_profile.role = 'class_teacher' THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.student_enrollments se
            JOIN public.class_teacher_assignments cta ON cta.classroom_id = se.classroom_id
            WHERE se.student_id = p_target_user_id
              AND cta.teacher_id = v_caller_id
        ) THEN
            RAISE EXCEPTION 'Access denied. Student is not enrolled in your assigned classroom.';
        END IF;
    END IF;

    -- 7. Field validation
    IF p_display_name IS NOT NULL THEN
        v_clean_name := trim(p_display_name);
        IF v_clean_name = '' THEN
            RAISE EXCEPTION 'Display name cannot be empty.';
        END IF;
        IF length(v_clean_name) > 100 THEN
            RAISE EXCEPTION 'Display name cannot exceed 100 characters.';
        END IF;
    END IF;

    IF p_phone IS NOT NULL THEN
        v_clean_phone := trim(p_phone);
        IF v_clean_phone <> '' THEN
            IF length(v_clean_phone) < 7 OR length(v_clean_phone) > 20 THEN
                RAISE EXCEPTION 'Invalid phone format: %. Must be between 7 and 20 characters.', p_phone;
            END IF;
        ELSE
            v_clean_phone := NULL;
        END IF;
    END IF;

    -- 8. Perform update (strictly touches only display_name, phone, updated_at)
    -- Protected institutional fields (usn, role, status, department, semester, section, college) are NEVER modified.
    UPDATE public.profiles
    SET
        display_name = COALESCE(v_clean_name, display_name),
        phone = CASE
            WHEN p_phone IS NOT NULL THEN v_clean_phone
            ELSE phone
        END,
        updated_at = now()
    WHERE id = p_target_user_id
    RETURNING id, display_name, phone, updated_at
    INTO v_ret_id, v_ret_display_name, v_ret_phone, v_ret_updated_at;

    -- 9. Record audit log if audit_logs table exists
    BEGIN
        INSERT INTO public.audit_logs (
            action,
            target_resource,
            details,
            performed_by,
            performer_name,
            performer_role,
            status,
            created_at
        ) VALUES (
            'Student Contact Updated',
            v_ret_display_name || ' (' || COALESCE(v_target_profile.usn, p_target_user_id::text) || ')',
            'Contact/display details updated by ' || v_caller_profile.role || ' (' || v_caller_profile.display_name || ')',
            v_caller_id,
            COALESCE(v_caller_profile.display_name, 'Class Teacher'),
            v_caller_profile.role,
            'info',
            now()
        );
    EXCEPTION WHEN OTHERS THEN
        -- Audit logging failure should not abort the profile update transaction
        NULL;
    END;

    -- 10. Return strictly the minimal necessary data to the caller
    RETURN jsonb_build_object(
        'id', v_ret_id,
        'display_name', v_ret_display_name,
        'phone', v_ret_phone,
        'updated_at', v_ret_updated_at
    );
END;
$$;

-- Revoke execution from PUBLIC / anon
REVOKE ALL ON FUNCTION public.coordinator_update_student_profile(uuid, text, text) FROM PUBLIC;

-- Grant execution to authenticated users (role & enrollment checks strictly enforced internally)
GRANT EXECUTE ON FUNCTION public.coordinator_update_student_profile(uuid, text, text) TO authenticated;

COMMIT;
