/**
 * Supabase data-access helpers for Academio.
 *
 * Every function in this file maps 1-to-1 to a table or RPC function
 * defined in supabase/migrations/001_initial_schema.sql.
 *
 * Rules:
 *  - Never expose join_code to the client; use the request_classroom_join RPC.
 *  - Respect RLS: the anon role has no grants; all calls require a session.
 *  - Return typed results; callers handle UI-layer error display.
 */

import { supabase, isSupabaseConfigured } from './client';
import type {
  UserRole,
  ProfileRow,
  ClassroomRow,
  SubjectRow,
  ClassTeacherAssignmentRow,
  SubjectTeacherAssignmentRow,
  SubjectTeachingRequestRow,
  StudentEnrollmentRow,
  JoinRequestRow,
  AttendanceRecordRow,
  IAMarkRow,
  AssignmentMarkRow,
  AuditLogRow,
  AuditLogInsert,
  AttendanceRecordInsert,
  IAMarkInsert,
  AssignmentMarkInsert,
  AcademicConfigRow,
  AcademicConfigUpdate,
  AnnouncementRow,
  AnnouncementInsert,
  AnnouncementUpdate,
  NotificationRow,
  NotificationInsert,
  NotificationUpdate,
  PersistentAssignmentRow,
  PersistentAssignmentInsert,
  PersistentAssignmentUpdate,
  AssignmentSubmissionRow,
  AssignmentSubmissionInsert,
  AssignmentSubmissionUpdate,
  TimetableRow,
  TimetableInsert,
  ProfileUpdates,
  StudentProfileUpdates,
  AdminProfileUpdates,
  CoordinatorStudentProfileUpdates,
  CoordinatorStudentProfileResult,
  AdminProvisionUserPayload,
  ProvisionedUserResult,
} from './types';
import {
  PROFILE_SELECT_FIELDS,
  getProfileSelectFields,
  isStatusColumnMissingError,
  markProfileStatusUnsupported,
  markProfileStatusSupported,
  checkSupportsProfileStatus,
  normalizeProfileRow,
  stripStatusField,
} from './profile-helpers';

// ─── Generic result wrapper ───────────────────────────────────────────────────

export interface Result<T> {
  data: T | null;
  error: string | null;
}

function ok<T>(data: T): Result<T> {
  return { data, error: null };
}

function fail<T>(error: unknown): Result<T> {
  const msg = error instanceof Error
    ? error.message
    : typeof error === 'string'
    ? error
    : 'An unexpected error occurred.';
  return { data: null, error: msg };
}

// ─── Profiles ─────────────────────────────────────────────────────────────────

/** Fetch a single profile by its UUID (subject to RLS can_view_profile). */
export async function getProfile(profileId: string): Promise<Result<ProfileRow>> {
  let selectFields = getProfileSelectFields();
  let { data, error } = await supabase
    .from('profiles')
    .select(selectFields)
    .eq('id', profileId)
    .single();

  if (error && isStatusColumnMissingError(error)) {
    markProfileStatusUnsupported();
    selectFields = getProfileSelectFields();
    const retry = await supabase
      .from('profiles')
      .select(selectFields)
      .eq('id', profileId)
      .single();
    data = retry.data;
    error = retry.error;
  } else if (!error && data && checkSupportsProfileStatus() === null) {
    markProfileStatusSupported();
  }

  if (error) return fail(error.message);
  return ok(normalizeProfileRow(data));
}

/** List all profiles visible to the current user (admin sees all). */
export async function listProfiles(): Promise<Result<ProfileRow[]>> {
  let selectFields = getProfileSelectFields();
  let { data, error } = await supabase
    .from('profiles')
    .select(selectFields)
    .order('display_name');

  if (error && isStatusColumnMissingError(error)) {
    markProfileStatusUnsupported();
    selectFields = getProfileSelectFields();
    const retry = await supabase
      .from('profiles')
      .select(selectFields)
      .order('display_name');
    data = retry.data;
    error = retry.error;
  } else if (!error && data && checkSupportsProfileStatus() === null) {
    markProfileStatusSupported();
  }

  if (error) return fail(error.message);
  return ok((data ?? []).map(normalizeProfileRow));
}

/** List profiles filtered by role (admin use). */
export async function listProfilesByRole(role: UserRole): Promise<Result<ProfileRow[]>> {
  let selectFields = getProfileSelectFields();
  let { data, error } = await supabase
    .from('profiles')
    .select(selectFields)
    .eq('role', role)
    .order('display_name');

  if (error && isStatusColumnMissingError(error)) {
    markProfileStatusUnsupported();
    selectFields = getProfileSelectFields();
    const retry = await supabase
      .from('profiles')
      .select(selectFields)
      .eq('role', role)
      .order('display_name');
    data = retry.data;
    error = retry.error;
  } else if (!error && data && checkSupportsProfileStatus() === null) {
    markProfileStatusSupported();
  }

  if (error) return fail(error.message);
  return ok((data ?? []).map(normalizeProfileRow));
}

/**
 * Update permitted profile fields for a user.
 * Role changes must be done via the Supabase SQL editor by an admin.
 */
export async function updateProfile(
  profileId: string,
  updates: ProfileUpdates
): Promise<Result<ProfileRow>> {
  // Strip status to ensure it is never dispatched in client updates
  const safeUpdates = stripStatusField(updates);

  let selectFields = getProfileSelectFields();
  let { data, error } = await supabase
    .from('profiles')
    .update(safeUpdates)
    .eq('id', profileId)
    .select(selectFields)
    .single();

  if (error && isStatusColumnMissingError(error)) {
    markProfileStatusUnsupported();
    selectFields = getProfileSelectFields();
    const retry = await supabase
      .from('profiles')
      .update(safeUpdates)
      .eq('id', profileId)
      .select(selectFields)
      .single();
    data = retry.data;
    error = retry.error;
  } else if (!error && data && checkSupportsProfileStatus() === null) {
    markProfileStatusSupported();
  }

  if (error) return fail(error.message);
  return ok(normalizeProfileRow(data));
}

/**
 * Update institutional profile fields for a user.
 * Administrator-only operation executed via the admin_update_profile RPC.
 * Compatible with both Migration 004 (7 params) and Migration 009 (9 params).
 */
export async function adminUpdateProfile(
  targetUserId: string,
  updates: AdminProfileUpdates
): Promise<Result<ProfileRow>> {
  let { data, error } = await supabase.rpc('admin_update_profile', {
    p_target_user_id: targetUserId,
    p_college: updates.college ?? null,
    p_department: updates.department ?? null,
    p_semester: updates.semester ?? null,
    p_section: updates.section ?? null,
    p_usn: updates.usn ?? null,
    p_role: updates.role ?? null,
    p_display_name: updates.display_name ?? null,
    p_phone: updates.phone ?? null,
  });

  // Fallback to 7-argument signature if Migration 009 is not yet applied
  if (error && (
    error.message.includes('function') ||
    error.message.includes('parameter') ||
    error.message.includes('candidate')
  )) {
    const fallback = await supabase.rpc('admin_update_profile', {
      p_target_user_id: targetUserId,
      p_college: updates.college ?? null,
      p_department: updates.department ?? null,
      p_semester: updates.semester ?? null,
      p_section: updates.section ?? null,
      p_usn: updates.usn ?? null,
      p_role: updates.role ?? null,
    });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) return fail(error.message);
  return ok(normalizeProfileRow(data));
}

/**
 * Update permitted student contact information (display name, phone).
 * Authorized for Administrators and assigned Class Teachers via coordinator_update_student_profile RPC.
 * Strictly prevents modifications to institutional identifiers or roles.
 * Returns only minimal identity and contact data (id, display_name, phone, updated_at).
 */
export async function coordinatorUpdateStudentProfile(
  targetUserId: string,
  updates: CoordinatorStudentProfileUpdates
): Promise<Result<CoordinatorStudentProfileResult>> {
  const { data, error } = await supabase.rpc('coordinator_update_student_profile', {
    p_target_user_id: targetUserId,
    p_phone: updates.phone ?? null,
    p_display_name: updates.display_name ?? null,
  });

  if (error) return fail(error.message);
  return ok(data as CoordinatorStudentProfileResult);
}

export interface CoordinatorFacultyProfileUpdates {
  display_name?: string | null;
  phone?: string | null;
  department?: string | null;
  usn?: string | null;
}

/**
 * Update permitted Subject Teacher profile details (display_name, phone, department, usn).
 * Authorized for Administrators and active Class Teachers within the same college.
 */
export async function coordinatorUpdateFacultyProfile(
  targetUserId: string,
  updates: CoordinatorFacultyProfileUpdates
): Promise<Result<{ id: string; display_name: string; phone: string | null; department: string | null; usn: string | null; role: string; status: string }>> {
  const { data, error } = await supabase.rpc('coordinator_update_faculty_profile' as any, {
    p_target_user_id: targetUserId,
    p_display_name: updates.display_name ?? null,
    p_phone: updates.phone ?? null,
    p_department: updates.department ?? null,
    p_usn: updates.usn ?? null,
  });

  if (error) return fail(error.message);
  return ok(data as any);
}

/**
 * Toggle Subject Teacher account status (active, inactive, suspended).
 * Authorized for Administrators and active Class Teachers within the same college.
 */
export async function coordinatorToggleFacultyStatus(
  targetUserId: string,
  newStatus: 'active' | 'inactive' | 'suspended'
): Promise<Result<{ id: string; display_name: string; role: string; status: string }>> {
  const { data, error } = await supabase.rpc('coordinator_toggle_faculty_status' as any, {
    p_target_user_id: targetUserId,
    p_new_status: newStatus,
  });

  if (error) return fail(error.message);
  return ok(data as any);
}

/**
 * Synchronize caller admin profile in public.profiles.
 * Ensures the administrator's profile row is created and marked active.
 */
export async function syncCallerAdminProfile(): Promise<Result<{ success: boolean }>> {
  try {
    const { data, error } = await supabase.rpc('sync_caller_admin_profile', {});
    if (error) return fail(error.message);
    return ok(data);
  } catch (err: unknown) {
    return fail(err);
  }
}

/**
 * Provision and invite a new user (teacher, class teacher, admin, student).
 * Invokes the secure admin-provision-user Edge Function using caller's JWT.
 * The service-role key is kept exclusively on the server and never exposed to the client.
 */
export async function adminProvisionUser(
  payload: AdminProvisionUserPayload
): Promise<Result<ProvisionedUserResult>> {
  try {
    let { data, error } = await supabase.functions.invoke('admin-provision-user', {
      body: payload,
    });

    if (error) {
      let detailedMsg = error.message;
      try {
        if ('context' in error && (error as any).context && typeof (error as any).context.json === 'function') {
          const body = await (error as any).context.json();
          if (body?.error) detailedMsg = body.error;
        }
      } catch {
        // Fall back to default error message if body parsing fails
      }

      // If caller profile was missing, self-heal via RPC and retry once
      if (detailedMsg?.includes('Caller profile not found')) {
        try {
          const syncRes = await supabase.rpc('sync_caller_admin_profile', {});
          if (!syncRes.error) {
            const retry = await supabase.functions.invoke('admin-provision-user', {
              body: payload,
            });
            if (!retry.error && retry.data?.success && retry.data?.user) {
              return ok(retry.data.user as ProvisionedUserResult);
            }
          }
        } catch {
          // Continue with standard error reporting if retry fails
        }
      }

      if (detailedMsg?.includes('Failed to send') || detailedMsg?.includes('404')) {
        return fail(
          'Edge Function "admin-provision-user" is not deployed yet. Please deploy the function via Supabase CLI or invite users via Supabase Dashboard.'
        );
      }
      return fail(detailedMsg || 'Failed to provision user account');
    }

    if (!data?.success || !data?.user) {
      return fail(data?.error || 'Invalid response from provisioning service');
    }

    return ok(data.user as ProvisionedUserResult);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Provisioning failed';
    return fail(message);
  }
}

/**
 * Update a user's account role.
 * Administrator-only operation executed via the admin_update_user_role RPC.
 */
export async function adminUpdateUserRole(
  targetUserId: string,
  newRole: UserRole
): Promise<Result<ProfileRow>> {
  const { data, error } = await supabase.rpc('admin_update_user_role', {
    p_target_user_id: targetUserId,
    p_new_role: newRole,
  });
  if (error) return fail(error.message);
  return ok(normalizeProfileRow(data));
}

// ─── Classrooms ───────────────────────────────────────────────────────────────

/**
 * List active classrooms via the classrooms_public view (join_code excluded).
 * Authenticated users can call this.
 */
export async function listActiveClassrooms(): Promise<Result<Omit<ClassroomRow, never>[]>> {
  const { data, error } = await supabase
    .from('classrooms_public')
    .select('id, name, semester, section, academic_year, status, created_at, updated_at')
    .order('name');
  if (error) return fail(error.message);
  return ok((data ?? []) as ClassroomRow[]);
}

/**
 * Fetch a single classroom (all fields visible to the caller per RLS).
 * join_code column is not granted to the authenticated role,
 * so it will never appear even if requested.
 */
export async function getClassroom(classroomId: string): Promise<Result<ClassroomRow>> {
  const { data, error } = await supabase
    .from('classrooms')
    .select('id, name, semester, section, academic_year, status, created_at, updated_at')
    .eq('id', classroomId)
    .single();
  if (error) return fail(error.message);
  return ok(data as ClassroomRow);
}

/** Create a classroom (admin only — enforced by RLS). */
export async function createClassroom(params: {
  name: string;
  semester: string;
  section: string;
  academic_year: string;
  join_code: string;
  status?: 'active' | 'inactive';
}): Promise<Result<ClassroomRow>> {
  const { data, error } = await supabase
    .from('classrooms')
    .insert(params)
    .select('id, name, semester, section, academic_year, status, created_at, updated_at')
    .single();
  if (error) return fail(error.message);
  return ok(data as ClassroomRow);
}

/** Update classroom metadata (admin only). */
export async function updateClassroom(
  classroomId: string,
  updates: {
    name?: string;
    semester?: string;
    section?: string;
    academic_year?: string;
    join_code?: string;
    status?: 'active' | 'inactive';
  }
): Promise<Result<ClassroomRow>> {
  const { data, error } = await supabase
    .from('classrooms')
    .update(updates)
    .eq('id', classroomId)
    .select('id, name, semester, section, academic_year, status, created_at, updated_at');
  if (error) return fail(error.message);
  if (!data || data.length === 0) {
    return fail('You do not have permission to update this classroom, or it no longer exists.');
  }
  return ok(data[0] as ClassroomRow);
}

// ─── Subjects ─────────────────────────────────────────────────────────────────

export async function listSubjects(): Promise<Result<SubjectRow[]>> {
  const { data, error } = await supabase
    .from('subjects')
    .select('id, name, code, created_at, updated_at')
    .order('code');
  if (error) return fail(error.message);
  return ok((data ?? []) as SubjectRow[]);
}

export async function getSubject(subjectId: string): Promise<Result<SubjectRow>> {
  const { data, error } = await supabase
    .from('subjects')
    .select('id, name, code, created_at, updated_at')
    .eq('id', subjectId)
    .single();
  if (error) return fail(error.message);
  return ok(data as SubjectRow);
}

export async function createSubject(params: { name: string; code: string }): Promise<Result<SubjectRow>> {
  const { data, error } = await supabase
    .from('subjects')
    .insert(params)
    .select('id, name, code, created_at, updated_at')
    .single();
  if (error) return fail(error.message);
  return ok(data as SubjectRow);
}

// ─── Class Teacher Assignments ────────────────────────────────────────────────

export async function listClassTeacherAssignments(classroomId?: string): Promise<Result<ClassTeacherAssignmentRow[]>> {
  let query = supabase
    .from('class_teacher_assignments')
    .select('classroom_id, teacher_id, assigned_at');
  if (classroomId) query = query.eq('classroom_id', classroomId);
  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok((data ?? []) as ClassTeacherAssignmentRow[]);
}

/**
 * Assign or reassign a class teacher to a classroom (admin only).
 * Checks existing `class_teacher_assignments` rows for the classroom first:
 * - If an assignment already exists for the classroom, updates its `teacher_id` (or returns it if unchanged)
 *   to preserve the `(classroom_id, teacher_id)` primary key without duplicate-key errors.
 * - If none exists, inserts a new row, with duplicate-key race recovery.
 */
export async function assignClassTeacher(classroomId: string, teacherId: string): Promise<Result<ClassTeacherAssignmentRow>> {
  const { data: existingRows, error: fetchErr } = await supabase
    .from('class_teacher_assignments')
    .select('classroom_id, teacher_id, assigned_at')
    .eq('classroom_id', classroomId);

  if (fetchErr) return fail(fetchErr.message);

  const existing = (existingRows ?? []) as ClassTeacherAssignmentRow[];

  if (existing.length > 0) {
    const alreadyAssigned = existing.find((row) => row.teacher_id === teacherId);
    if (alreadyAssigned) {
      if (existing.length > 1) {
        await supabase
          .from('class_teacher_assignments')
          .delete()
          .eq('classroom_id', classroomId)
          .neq('teacher_id', teacherId);
      }
      return ok(alreadyAssigned);
    }

    const primaryExisting = existing[0];
    const { data: updated, error: updateErr } = await supabase
      .from('class_teacher_assignments')
      .update({ teacher_id: teacherId, assigned_at: new Date().toISOString() })
      .eq('classroom_id', classroomId)
      .eq('teacher_id', primaryExisting.teacher_id)
      .select('classroom_id, teacher_id, assigned_at')
      .single();

    if (updateErr) return fail(updateErr.message);

    if (existing.length > 1) {
      await supabase
        .from('class_teacher_assignments')
        .delete()
        .eq('classroom_id', classroomId)
        .neq('teacher_id', teacherId);
    }

    return ok(updated as ClassTeacherAssignmentRow);
  }

  const { data: inserted, error: insertErr } = await supabase
    .from('class_teacher_assignments')
    .insert({ classroom_id: classroomId, teacher_id: teacherId })
    .select('classroom_id, teacher_id, assigned_at')
    .single();

  if (insertErr) {
    // Handle concurrent insert race cleanly
    if (insertErr.code === '23505' || insertErr.message.toLowerCase().includes('duplicate key')) {
      const { data: raceRows, error: raceFetchErr } = await supabase
        .from('class_teacher_assignments')
        .select('classroom_id, teacher_id, assigned_at')
        .eq('classroom_id', classroomId);
      if (raceFetchErr) return fail(raceFetchErr.message);
      const existingAfterRace = (raceRows ?? []) as ClassTeacherAssignmentRow[];
      const matched = existingAfterRace.find((r) => r.teacher_id === teacherId);
      if (matched) return ok(matched);
      if (existingAfterRace.length > 0) {
        const { data: raceUpdated, error: raceUpdateErr } = await supabase
          .from('class_teacher_assignments')
          .update({ teacher_id: teacherId, assigned_at: new Date().toISOString() })
          .eq('classroom_id', classroomId)
          .eq('teacher_id', existingAfterRace[0].teacher_id)
          .select('classroom_id, teacher_id, assigned_at')
          .single();
        if (raceUpdateErr) return fail(raceUpdateErr.message);
        return ok(raceUpdated as ClassTeacherAssignmentRow);
      }
    }
    return fail(insertErr.message);
  }

  return ok(inserted as ClassTeacherAssignmentRow);
}

export async function removeClassTeacherAssignment(classroomId: string, teacherId?: string): Promise<Result<void>> {
  let query = supabase
    .from('class_teacher_assignments')
    .delete()
    .eq('classroom_id', classroomId);
  if (teacherId) {
    query = query.eq('teacher_id', teacherId);
  }
  const { error } = await query;
  if (error) return fail(error.message);
  return ok(undefined);
}

// ─── Subject Teacher Assignments ──────────────────────────────────────────────

export async function listSubjectTeacherAssignments(classroomId: string): Promise<Result<SubjectTeacherAssignmentRow[]>> {
  const { data, error } = await supabase
    .from('subject_teacher_assignments')
    .select('classroom_id, subject_id, teacher_id, assigned_at')
    .eq('classroom_id', classroomId);
  if (error) return fail(error.message);
  return ok((data ?? []) as SubjectTeacherAssignmentRow[]);
}

/** List teaching assignment requests (optionally scoped to a classroom). */
export async function listTeachingRequests(classroomId?: string): Promise<Result<SubjectTeachingRequestRow[]>> {
  let query = supabase
    .from('subject_teacher_assignment_requests')
    .select('id, classroom_id, subject_id, teacher_id, status, requested_by, requested_at, responded_at, response_note, updated_at')
    .order('requested_at', { ascending: false });

  if (classroomId) {
    query = query.eq('classroom_id', classroomId);
  }

  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok((data ?? []) as SubjectTeachingRequestRow[]);
}

/** List teaching assignment requests for the currently logged-in teacher. */
export async function listMyTeachingRequests(): Promise<Result<SubjectTeachingRequestRow[]>> {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData?.user) return fail(userErr?.message || 'Not authenticated');

  const { data, error } = await supabase
    .from('subject_teacher_assignment_requests')
    .select('id, classroom_id, subject_id, teacher_id, status, requested_by, requested_at, responded_at, response_note, updated_at')
    .eq('teacher_id', userData.user.id)
    .order('requested_at', { ascending: false });

  if (error) return fail(error.message);
  return ok((data ?? []) as SubjectTeachingRequestRow[]);
}

/** Assign or request a subject teacher assignment (creates a pending request). */
export async function requestSubjectTeacherAssignment(
  classroomId: string,
  subjectId: string,
  teacherId: string
): Promise<Result<SubjectTeachingRequestRow>> {
  const { data, error } = await (supabase.rpc as any)('request_subject_teacher_assignment', {
    p_classroom_id: classroomId,
    p_subject_id: subjectId,
    p_teacher_id: teacherId,
  });
  if (error) return fail(error.message);
  return ok(data as SubjectTeachingRequestRow);
}

/** Teacher accepts or rejects a pending teaching assignment request. */
export async function respondToTeachingRequest(
  classroomId: string,
  subjectId: string,
  decision: 'accepted' | 'rejected',
  note?: string
): Promise<Result<SubjectTeachingRequestRow>> {
  const { data, error } = await (supabase.rpc as any)('respond_to_teaching_request', {
    p_classroom_id: classroomId,
    p_subject_id: subjectId,
    p_decision: decision,
    p_note: note || null,
  });
  if (error) return fail(error.message);
  return ok(data as SubjectTeachingRequestRow);
}

/** Cancel a pending or active teaching request/assignment cleanly. */
export async function cancelTeachingRequest(
  classroomId: string,
  subjectId: string,
  teacherId: string
): Promise<Result<boolean>> {
  const { data, error } = await (supabase.rpc as any)('cancel_teaching_request', {
    p_classroom_id: classroomId,
    p_subject_id: subjectId,
    p_teacher_id: teacherId,
  });
  if (error) return fail(error.message);
  return ok(Boolean(data));
}

/** Assign or reassign a subject teacher to a classroom course (creates pending request). */
export async function assignSubjectTeacher(
  classroomId: string,
  subjectId: string,
  teacherId: string
): Promise<Result<SubjectTeachingRequestRow>> {
  return requestSubjectTeacherAssignment(classroomId, subjectId, teacherId);
}

/** Remove a subject teacher assignment from a classroom. */
export async function removeSubjectTeacherAssignment(
  classroomId: string,
  subjectId: string,
  teacherId: string
): Promise<Result<void>> {
  const { error } = await supabase
    .from('subject_teacher_assignments')
    .delete()
    .eq('classroom_id', classroomId)
    .eq('subject_id', subjectId)
    .eq('teacher_id', teacherId);
  if (error) return fail(error.message);
  return ok(undefined);
}

// ─── Student Enrollments ──────────────────────────────────────────────────────

/** List enrollments for a classroom (class teacher / admin). */
export async function listEnrollments(classroomId: string): Promise<Result<StudentEnrollmentRow[]>> {
  const { data, error } = await supabase
    .from('student_enrollments')
    .select('classroom_id, student_id, enrolled_at')
    .eq('classroom_id', classroomId)
    .order('enrolled_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as StudentEnrollmentRow[]);
}

/** Enroll a student in a classroom (Class Teacher or Admin). */
export async function addEnrollment(
  classroomId: string,
  studentId: string
): Promise<Result<StudentEnrollmentRow>> {
  const { data, error } = await supabase
    .from('student_enrollments')
    .insert({
      classroom_id: classroomId,
      student_id: studentId,
    })
    .select('classroom_id, student_id, enrolled_at')
    .single();
  if (error) return fail(error.message);
  return ok(data as StudentEnrollmentRow);
}

/** Remove a student enrollment from a classroom (Class Teacher or Admin). */
export async function removeEnrollment(
  classroomId: string,
  studentId: string
): Promise<Result<void>> {
  const { error } = await supabase
    .from('student_enrollments')
    .delete()
    .eq('classroom_id', classroomId)
    .eq('student_id', studentId);
  if (error) return fail(error.message);
  return ok(undefined);
}

export interface EnrollableStudentSummary {
  id: string;
  display_name: string;
  usn: string | null;
  department: string | null;
  semester: number | null;
  section: string | null;
}

/**
 * List existing active self-registered students in the same college
 * who are not yet enrolled in the target classroom.
 */
export async function listCollegeStudentsForEnrollment(
  classroomId: string,
  search?: string
): Promise<Result<EnrollableStudentSummary[]>> {
  const { data, error } = await supabase.rpc('list_college_students_for_enrollment', {
    p_classroom_id: classroomId,
    p_search: search?.trim() || null,
  });
  if (error) return fail(error.message);
  return ok((data || []) as EnrollableStudentSummary[]);
}

/**
 * Enroll an existing self-registered student into an authorized classroom
 * (Admin, Class Teacher of classroom, or Subject Teacher of classroom).
 */
export async function enrollStudentInClassroom(
  classroomId: string,
  studentId: string
): Promise<Result<StudentEnrollmentRow>> {
  const { data, error } = await supabase.rpc('enroll_student_in_classroom', {
    p_classroom_id: classroomId,
    p_student_id: studentId,
  });
  if (error) return fail(error.message);
  return ok(data as StudentEnrollmentRow);
}

/** List classrooms a student is enrolled in. If studentId is omitted, uses the authenticated user. */
export async function listMyEnrollments(studentId?: string): Promise<Result<StudentEnrollmentRow[]>> {
  let targetId = studentId;
  if (!targetId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return fail('Not authenticated.');
    targetId = user.id;
  }
  const { data, error } = await supabase
    .from('student_enrollments')
    .select('classroom_id, student_id, enrolled_at')
    .eq('student_id', targetId);
  if (error) return fail(error.message);
  return ok((data ?? []) as StudentEnrollmentRow[]);
}

/** List all student enrollments across all classrooms (admin use). */
export async function listAllEnrollments(): Promise<Result<StudentEnrollmentRow[]>> {
  const { data, error } = await supabase
    .from('student_enrollments')
    .select('classroom_id, student_id, enrolled_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as StudentEnrollmentRow[]);
}

/** List all accepted subject teacher assignments across all classrooms. */
export async function listAllSubjectTeacherAssignments(): Promise<Result<SubjectTeacherAssignmentRow[]>> {
  const { data, error } = await supabase
    .from('subject_teacher_assignments')
    .select('classroom_id, subject_id, teacher_id, assigned_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as SubjectTeacherAssignmentRow[]);
}

// ─── Audit Logs ───────────────────────────────────────────────────────────────

export interface ListAuditLogsOptions {
  page?: number;
  pageSize?: number;
  action?: string;
  performer?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
}

export interface ListAuditLogsResult {
  rows: AuditLogRow[];
  totalCount: number;
}

/**
 * List genuine audit logs from public.audit_logs (admin only).
 * Supports server-side pagination, date range filtering, action, user, and full-text search.
 */
export async function listAuditLogs(
  options?: ListAuditLogsOptions
): Promise<Result<ListAuditLogsResult>> {
  let query = supabase
    .from('audit_logs')
    .select(
      'id, action, target_resource, details, performed_by, performer_name, performer_role, status, created_at',
      { count: 'exact' }
    );

  if (options?.action && options.action !== 'all') {
    query = query.eq('action', options.action);
  }

  if (options?.status && options.status !== 'all') {
    query = query.eq('status', options.status as 'error' | 'info' | 'warning' | 'success');
  }

  if (options?.performer && options.performer !== 'all') {
    query = query.ilike('performer_name', `%${options.performer}%`);
  }

  if (options?.startDate) {
    query = query.gte('created_at', options.startDate);
  }

  if (options?.endDate) {
    const end = options.endDate.includes('T') ? options.endDate : `${options.endDate}T23:59:59.999Z`;
    query = query.lte('created_at', end);
  }

  if (options?.search && options.search.trim()) {
    const cleanSearch = options.search.trim().replace(/[,()]/g, '');
    if (cleanSearch) {
      query = query.or(
        `action.ilike.%${cleanSearch}%,target_resource.ilike.%${cleanSearch}%,details.ilike.%${cleanSearch}%,performer_name.ilike.%${cleanSearch}%`
      );
    }
  }

  query = query.order('created_at', { ascending: false });

  if (options?.page !== undefined && options?.pageSize !== undefined) {
    const from = (options.page - 1) * options.pageSize;
    const to = from + options.pageSize - 1;
    query = query.range(from, to);
  } else if (options?.pageSize !== undefined) {
    query = query.limit(options.pageSize);
  } else {
    query = query.limit(50);
  }

  const { data, count, error } = await query;
  if (error) return fail(error.message);
  return ok({
    rows: (data ?? []) as AuditLogRow[],
    totalCount: count ?? (data?.length ?? 0),
  });
}

const AUTHORIZED_AUDIT_ACTIONS = new Set([
  'Account Created',
  'Account Updated',
  'Account Activated',
  'Account Deactivated',
  'Institutional Policy Updated',
  'Student Profile Updated',
  'Student Record Removed',
  'Classroom Assigned',
  'Classroom Unassigned',
  'User Role Changed',
  'Administrative Notice',
]);

/**
 * Record a genuine audit log entry via the secure database RPC.
 * Performer ID and role are strictly derived on the database from auth.uid()
 * and public.profiles. Client-supplied identity fields are never trusted.
 */
export async function logAuditEvent(params: {
  action: string;
  targetResource: string;
  details: string;
  status?: 'success' | 'warning' | 'info' | 'error';
}): Promise<Result<AuditLogRow>> {
  let rpcAction = params.action.trim();
  let rpcDetails = params.details;

  if (!AUTHORIZED_AUDIT_ACTIONS.has(rpcAction)) {
    if (rpcAction.includes('Account Created')) {
      rpcAction = 'Account Created';
    } else if (rpcAction.includes('Appointed') || rpcAction.includes('Allotted')) {
      rpcAction = 'Classroom Assigned';
    } else if (rpcAction.includes('Teacher Removed')) {
      rpcAction = 'Classroom Unassigned';
    } else {
      rpcDetails = `[${rpcAction}] ${rpcDetails}`;
      rpcAction = 'Administrative Notice';
    }
  }

  const { data, error } = await supabase.rpc('log_audit_event', {
    p_action: rpcAction,
    p_target_resource: params.targetResource,
    p_details: rpcDetails,
    p_status: params.status || 'info',
  });
  if (error) return fail(error.message);
  return ok(data as AuditLogRow);
}

/**
 * Backward-compatible wrapper for recording audit logs.
 * Routes directly to the secure database-side log_audit_event RPC.
 */
export async function insertAuditLog(log: {
  action: string;
  target_resource: string;
  details: string;
  status?: 'success' | 'warning' | 'info' | 'error';
  performed_by?: string | null;
  performer_name?: string;
  performer_role?: string;
}): Promise<Result<AuditLogRow>> {
  return logAuditEvent({
    action: log.action,
    targetResource: log.target_resource,
    details: log.details,
    status: log.status,
  });
}

// ─── Join Requests ────────────────────────────────────────────────────────────

/**
 * Submit a classroom join request via the secure RPC.
 * The join_code is never exposed through a direct SELECT.
 * Returns the UUID of the created (or existing) join_request.
 */
export async function requestClassroomJoin(joinCode: string): Promise<Result<string>> {
  const { data, error } = await supabase.rpc('request_classroom_join', {
    p_join_code: joinCode,
  });
  if (error) return fail(error.message);
  return ok(data as string);
}

/**
 * Approve or reject a pending join request (class teacher only via RPC).
 */
export async function respondToJoinRequest(
  requestId: string,
  decision: 'approved' | 'rejected'
): Promise<Result<void>> {
  const { error } = await supabase.rpc('respond_to_join_request', {
    p_request_id: requestId,
    p_decision: decision,
  });
  if (error) return fail(error.message);
  return ok(undefined);
}

export interface HydratedJoinRequestRow extends JoinRequestRow {
  classroom_name?: string | null;
  student_name?: string | null;
  student_email?: string | null;
  student_usn?: string | null;
  student_phone?: string | null;
  student_department?: string | null;
  student_semester?: number | null;
  student_section?: string | null;
}

/** List pending join requests for classrooms the class teacher manages (hydrated via RPC when available). */
export async function listJoinRequests(classroomId?: string): Promise<Result<HydratedJoinRequestRow[]>> {
  const { data: rpcData, error: rpcError } = await (supabase.rpc as any)('list_classroom_join_requests', {
    p_classroom_id: classroomId ?? null,
  });
  if (!rpcError && Array.isArray(rpcData)) {
    return ok(rpcData as HydratedJoinRequestRow[]);
  }

  let query = supabase
    .from('join_requests')
    .select('id, classroom_id, student_id, status, requested_at, responded_at')
    .order('requested_at', { ascending: false });
  if (classroomId) query = query.eq('classroom_id', classroomId);
  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok((data ?? []) as HydratedJoinRequestRow[]);
}

/** List the current student's own join requests. */
export async function listMyJoinRequests(): Promise<Result<JoinRequestRow[]>> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('Not authenticated.');
  const { data, error } = await supabase
    .from('join_requests')
    .select('id, classroom_id, student_id, status, requested_at, responded_at')
    .eq('student_id', user.id)
    .order('requested_at', { ascending: false });
  if (error) return fail(error.message);
  return ok((data ?? []) as JoinRequestRow[]);
}

// ─── Attendance Records ───────────────────────────────────────────────────────

/** List attendance records for a subject on a specific date (teacher view). */
export async function listAttendanceByDate(params: {
  classroomId: string;
  subjectId: string;
  date: string;  // "YYYY-MM-DD"
}): Promise<Result<AttendanceRecordRow[]>> {
  const { data, error } = await supabase
    .from('attendance_records')
    .select('id, classroom_id, subject_id, date_attended, student_id, present, recorded_by, recorded_at')
    .eq('classroom_id', params.classroomId)
    .eq('subject_id', params.subjectId)
    .eq('date_attended', params.date);
  if (error) return fail(error.message);
  return ok((data ?? []) as AttendanceRecordRow[]);
}

/** List all attendance records for an entire classroom or across all classrooms if omitted (Class Teacher / Admin view). */
export async function listClassroomAttendance(
  classroomId?: string
): Promise<Result<AttendanceRecordRow[]>> {
  let query = supabase
    .from('attendance_records')
    .select('id, classroom_id, subject_id, date_attended, student_id, present, recorded_by, recorded_at');
  if (classroomId) {
    query = query.eq('classroom_id', classroomId);
  }
  const { data, error } = await query.order('date_attended', { ascending: false });
  if (error) return fail(error.message);
  return ok((data ?? []) as AttendanceRecordRow[]);
}

/** List all attendance records across all classrooms (Admin global view). */
export async function listAllAttendanceRecords(): Promise<Result<AttendanceRecordRow[]>> {
  return listClassroomAttendance();
}

/** List a student's own attendance for a subject. */
export async function listMyAttendance(params: {
  classroomId: string;
  subjectId: string;
}): Promise<Result<AttendanceRecordRow[]>> {
  const { data, error } = await supabase
    .from('attendance_records')
    .select('id, classroom_id, subject_id, date_attended, student_id, present, recorded_by, recorded_at')
    .eq('classroom_id', params.classroomId)
    .eq('subject_id', params.subjectId)
    .order('date_attended');
  if (error) return fail(error.message);
  return ok((data ?? []) as AttendanceRecordRow[]);
}

/** List all attendance records for the current student across all subjects. */
export async function listMyAllAttendance(studentId?: string): Promise<Result<AttendanceRecordRow[]>> {
  let targetId = studentId;
  if (!targetId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return fail('Not authenticated.');
    targetId = user.id;
  }
  const { data, error } = await supabase
    .from('attendance_records')
    .select('id, classroom_id, subject_id, date_attended, student_id, present, recorded_by, recorded_at')
    .eq('student_id', targetId)
    .order('date_attended', { ascending: false });
  if (error) return fail(error.message);
  return ok((data ?? []) as AttendanceRecordRow[]);
}

/** List all attendance records for a specific classroom and subject (ordered by date descending). */
export async function listAttendanceSessions(params: {
  classroomId: string;
  subjectId: string;
}): Promise<Result<import('./types').AttendanceSessionRow[]>> {
  const { data, error } = await supabase
    .from('attendance_sessions')
    .select('id, classroom_id, subject_id, timetable_slot_id, session_date, period_number, start_time, end_time, topic, recorded_by, created_at, updated_at')
    .eq('classroom_id', params.classroomId)
    .eq('subject_id', params.subjectId)
    .order('session_date', { ascending: false })
    .order('period_number', { ascending: true });
  if (error) {
    if (error.code === '42P01') {
      return ok([]);
    }
    return fail(error.message);
  }
  return ok((data ?? []) as import('./types').AttendanceSessionRow[]);
}

export async function upsertAttendanceSession(params: {
  classroomId: string;
  subjectId: string;
  sessionDate: string;
  periodNumber: number;
  timetableSlotId?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  topic?: string | null;
}): Promise<Result<import('./types').AttendanceSessionRow>> {
  const { data, error } = await supabase.rpc('upsert_attendance_session', {
    p_classroom_id: params.classroomId,
    p_subject_id: params.subjectId,
    p_session_date: params.sessionDate,
    p_period_number: params.periodNumber || 1,
    p_timetable_slot_id: params.timetableSlotId || null,
    p_start_time: params.startTime || null,
    p_end_time: params.endTime || null,
    p_topic: params.topic || null,
  });
  if (error || !data) {
    return fail(error?.message || 'Failed to upsert attendance session.');
  }
  return ok(data as import('./types').AttendanceSessionRow);
}

export async function listSubjectAttendance(params: {
  classroomId: string;
  subjectId: string;
}): Promise<Result<AttendanceRecordRow[]>> {
  const { data, error } = await supabase
    .from('attendance_records')
    .select('id, classroom_id, subject_id, session_id, period_number, date_attended, student_id, present, recorded_by, recorded_at')
    .eq('classroom_id', params.classroomId)
    .eq('subject_id', params.subjectId)
    .order('date_attended', { ascending: false });
  if (error) return fail(error.message);
  return ok((data ?? []) as AttendanceRecordRow[]);
}

/** Bulk-insert attendance records for a session (subject teacher only). */
export async function insertAttendanceSession(
  records: AttendanceRecordInsert[]
): Promise<Result<AttendanceRecordRow[]>> {
  const { data, error } = await supabase
    .from('attendance_records')
    .insert(records)
    .select('id, classroom_id, subject_id, session_id, period_number, date_attended, student_id, present, recorded_by, recorded_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as AttendanceRecordRow[]);
}

/**
 * Bulk-upsert attendance records linked to session_id (conflict key: session_id,student_id)
 * with fallback to legacy (classroom_id,subject_id,date_attended,student_id) if session_id is absent.
 */
export async function upsertAttendanceRecords(
  records: AttendanceRecordInsert[]
): Promise<Result<AttendanceRecordRow[]>> {
  if (records.length === 0) return ok([]);
  const { data: authData } = await supabase.auth.getUser();
  const actorId = authData?.user?.id;
  if (!actorId) return fail('Authentication required to save attendance.');
  const payload = records.map((r) => ({ ...r, recorded_by: actorId }));
  const hasSessionId = payload.every((r) => Boolean(r.session_id));

  const { data, error } = await supabase
    .from('attendance_records')
    .upsert(payload, {
      onConflict: hasSessionId
        ? 'session_id,student_id'
        : 'classroom_id,subject_id,date_attended,student_id',
    })
    .select('id, classroom_id, subject_id, session_id, period_number, date_attended, student_id, present, recorded_by, recorded_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as AttendanceRecordRow[]);
}

/**
 * Atomically upsert an attendance_sessions row and link all student attendance_records to its session_id.
 */
export async function saveSessionAndAttendanceRecords(params: {
  classroomId: string;
  subjectId: string;
  sessionDate: string;
  periodNumber: number;
  timetableSlotId?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  topic?: string | null;
  records: Omit<AttendanceRecordInsert, 'session_id' | 'period_number'>[];
}): Promise<Result<{ session: import('./types').AttendanceSessionRow; records: AttendanceRecordRow[] }>> {
  const sessionRes = await upsertAttendanceSession({
    classroomId: params.classroomId,
    subjectId: params.subjectId,
    sessionDate: params.sessionDate,
    periodNumber: params.periodNumber,
    timetableSlotId: params.timetableSlotId,
    startTime: params.startTime,
    endTime: params.endTime,
    topic: params.topic,
  });
  if (sessionRes.error || !sessionRes.data) {
    return fail(sessionRes.error || 'Failed to save attendance session.');
  }
  const session = sessionRes.data;
  const linkedRecords: AttendanceRecordInsert[] = params.records.map((r) => ({
    ...r,
    session_id: session.id,
    period_number: session.period_number,
  }));
  const recRes = await upsertAttendanceRecords(linkedRecords);
  if (recRes.error || !recRes.data) {
    return fail(recRes.error || 'Failed to save attendance records.');
  }
  return ok({ session, records: recRes.data });
}

/** Update a single attendance record (subject teacher only). */
export async function updateAttendanceRecord(
  recordId: string,
  present: boolean
): Promise<Result<AttendanceRecordRow>> {
  const { data, error } = await supabase
    .from('attendance_records')
    .update({ present })
    .eq('id', recordId)
    .select('id, classroom_id, subject_id, date_attended, student_id, present, recorded_by, recorded_at')
    .single();
  if (error) return fail(error.message);
  return ok(data as AttendanceRecordRow);
}

// ─── IA Marks ─────────────────────────────────────────────────────────────────

/** List IA marks for a subject and IA number (teacher view). */
export async function listIAMarks(params: {
  classroomId: string;
  subjectId: string;
  iaNumber?: number;
}): Promise<Result<IAMarkRow[]>> {
  let query = supabase
    .from('ia_marks')
    .select('id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .eq('classroom_id', params.classroomId)
    .eq('subject_id', params.subjectId);
  if (params.iaNumber !== undefined) query = query.eq('ia_number', params.iaNumber);
  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok((data ?? []) as IAMarkRow[]);
}

/** List all IA marks for an entire classroom or across all classrooms if omitted (Class Teacher / Admin view). */
export async function listClassroomIAMarks(
  classroomId?: string
): Promise<Result<IAMarkRow[]>> {
  let query = supabase
    .from('ia_marks')
    .select('id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at');
  if (classroomId) {
    query = query.eq('classroom_id', classroomId);
  }
  const { data, error } = await query.order('subject_id').order('ia_number');
  if (error) return fail(error.message);
  return ok((data ?? []) as IAMarkRow[]);
}

/** List all IA marks across all classrooms (Admin global view). */
export async function listAllIAMarks(): Promise<Result<IAMarkRow[]>> {
  return listClassroomIAMarks();
}

/** List the current student's own IA marks. */
export async function listMyIAMarks(classroomId: string): Promise<Result<IAMarkRow[]>> {
  const { data, error } = await supabase
    .from('ia_marks')
    .select('id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .eq('classroom_id', classroomId)
    .order('subject_id')
    .order('ia_number');
  if (error) return fail(error.message);
  return ok((data ?? []) as IAMarkRow[]);
}

/** List all IA marks for the current student across all classrooms. */
export async function listMyAllIAMarks(studentId?: string): Promise<Result<IAMarkRow[]>> {
  let targetId = studentId;
  if (!targetId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return fail('Not authenticated.');
    targetId = user.id;
  }
  const { data, error } = await supabase
    .from('ia_marks')
    .select('id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .eq('student_id', targetId)
    .order('subject_id')
    .order('ia_number');
  if (error) return fail(error.message);
  return ok((data ?? []) as IAMarkRow[]);
}

/** Bulk-insert IA marks (subject teacher only). */
export async function insertIAMarks(records: IAMarkInsert[]): Promise<Result<IAMarkRow[]>> {
  const { data, error } = await supabase
    .from('ia_marks')
    .insert(records)
    .select('id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as IAMarkRow[]);
}

/** Bulk-upsert IA marks with conflict key (classroom_id, subject_id, ia_number, student_id). */
export async function upsertIAMarks(records: IAMarkInsert[]): Promise<Result<IAMarkRow[]>> {
  if (records.length === 0) return ok([]);
  const { data: authData } = await supabase.auth.getUser();
  const actorId = authData?.user?.id;
  if (!actorId) return fail('Authentication required to save IA marks.');
  const payload = records.map((r) => ({ ...r, entered_by: actorId }));

  const { data, error } = await supabase
    .from('ia_marks')
    .upsert(payload, { onConflict: 'classroom_id,subject_id,ia_number,student_id' })
    .select('id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as IAMarkRow[]);
}

/** Update a single IA mark (subject teacher only). */
export async function updateIAMark(
  markId: string,
  marksObtained: number
): Promise<Result<IAMarkRow>> {
  const { data, error } = await supabase
    .from('ia_marks')
    .update({ marks_obtained: marksObtained })
    .eq('id', markId)
    .select('id, classroom_id, subject_id, ia_number, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .single();
  if (error) return fail(error.message);
  return ok(data as IAMarkRow);
}

// ─── Assignment Marks ─────────────────────────────────────────────────────────

/** List assignment marks for a subject (teacher view). */
export async function listAssignmentMarks(params: {
  classroomId: string;
  subjectId: string;
  assignmentNo?: number;
}): Promise<Result<AssignmentMarkRow[]>> {
  let query = supabase
    .from('assignment_marks')
    .select('id, classroom_id, subject_id, assignment_no, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .eq('classroom_id', params.classroomId)
    .eq('subject_id', params.subjectId);
  if (params.assignmentNo !== undefined) query = query.eq('assignment_no', params.assignmentNo);
  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok((data ?? []) as AssignmentMarkRow[]);
}

/** List all assignment marks for an entire classroom (Class Teacher / Admin view). */
export async function listClassroomAssignmentMarks(
  classroomId: string
): Promise<Result<AssignmentMarkRow[]>> {
  const { data, error } = await supabase
    .from('assignment_marks')
    .select('id, classroom_id, subject_id, assignment_no, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .eq('classroom_id', classroomId)
    .order('subject_id')
    .order('assignment_no');
  if (error) return fail(error.message);
  return ok((data ?? []) as AssignmentMarkRow[]);
}

/** List the current student's own assignment marks. */
export async function listMyAssignmentMarks(classroomId: string): Promise<Result<AssignmentMarkRow[]>> {
  const { data, error } = await supabase
    .from('assignment_marks')
    .select('id, classroom_id, subject_id, assignment_no, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .eq('classroom_id', classroomId)
    .order('subject_id')
    .order('assignment_no');
  if (error) return fail(error.message);
  return ok((data ?? []) as AssignmentMarkRow[]);
}

/** Bulk-insert assignment marks (subject teacher only). */
export async function insertAssignmentMarks(records: AssignmentMarkInsert[]): Promise<Result<AssignmentMarkRow[]>> {
  const { data, error } = await supabase
    .from('assignment_marks')
    .insert(records)
    .select('id, classroom_id, subject_id, assignment_no, max_marks, student_id, marks_obtained, entered_by, entered_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as AssignmentMarkRow[]);
}

/** Bulk-upsert assignment marks with conflict key (classroom_id, subject_id, assignment_no, student_id). */
/** Bulk-upsert assignment marks with conflict key (classroom_id, subject_id, assignment_no, student_id). */
export async function upsertAssignmentMarks(records: AssignmentMarkInsert[]): Promise<Result<AssignmentMarkRow[]>> {
  if (records.length === 0) return ok([]);
  const { data: authData } = await supabase.auth.getUser();
  const actorId = authData?.user?.id;
  if (!actorId) return fail('Authentication required to save assignment marks.');
  const payload = records.map((r) => ({ ...r, entered_by: actorId }));

  const { data, error } = await supabase
    .from('assignment_marks')
    .upsert(payload, { onConflict: 'classroom_id,subject_id,assignment_no,student_id' })
    .select('id, classroom_id, subject_id, assignment_no, max_marks, student_id, marks_obtained, entered_by, entered_at');
  if (error) return fail(error.message);
  return ok((data ?? []) as AssignmentMarkRow[]);
}

/** Update a single assignment mark (subject teacher only). */
export async function updateAssignmentMark(
  markId: string,
  marksObtained: number
): Promise<Result<AssignmentMarkRow>> {
  const { data, error } = await supabase
    .from('assignment_marks')
    .update({ marks_obtained: marksObtained })
    .eq('id', markId)
    .select('id, classroom_id, subject_id, assignment_no, max_marks, student_id, marks_obtained, entered_by, entered_at')
    .single();
  if (error) return fail(error.message);
  return ok(data as AssignmentMarkRow);
}

// ─── Utility helpers ──────────────────────────────────────────────────────────

/**
 * Compute attendance percentage for a student across all attendance records.
 * Returns { attended, total, percentage }.
 */
export function computeAttendanceSummary(records: AttendanceRecordRow[]) {
  const total = records.length;
  const attended = records.filter((r) => r.present).length;
  const percentage = total === 0 ? 0 : Math.round((attended / total) * 1000) / 10;
  return { attended, total, percentage };
}

// ─── Student Correction Requests (Disputes) ───────────────────────────────────

/**
 * Fetch accepted subjects assigned to a student's classroom.
 */
export async function listClassroomSubjectsForStudent(
  classroomId: string
): Promise<Result<any[]>> {
  const { data, error } = await supabase
    .from('subject_teacher_assignments')
    .select(`
      classroom_id,
      subject_id,
      teacher_id,
      subjects:subject_id (id, code, name)
    `)
    .eq('classroom_id', classroomId);

  if (error) return fail(error.message);
  return ok(data ?? []);
}

/**
 * Resolve accepted subject teacher identities & display names for a student's enrolled classroom
 * via a strictly scoped SECURITY DEFINER RPC (never exposes unrelated faculty profiles).
 */
export async function listStudentClassroomFaculty(
  classroomId: string
): Promise<Result<Array<{ classroom_id: string; subject_id: string; teacher_id: string; teacher_name: string }>>> {
  const { data, error } = await (supabase.rpc as any)('get_student_classroom_faculty', {
    p_classroom_id: classroomId,
  });

  if (error) return fail(error.message);
  return ok((data ?? []) as Array<{ classroom_id: string; subject_id: string; teacher_id: string; teacher_name: string }>);
}

// ─── Phase 6: Admin Management & Academic Configuration APIs ─────────────────

export interface CreatedClassroomResult {
  id: string;
  name: string;
  semester: string;
  section: string;
  academic_year: string;
  join_code: string;
  status: string;
  class_teacher_id?: string | null;
}

/**
 * Toggle or update account status (active, suspended, inactive).
 * Administrator-only operation executed via admin_toggle_user_status RPC.
 */
export async function adminToggleUserStatus(
  targetUserId: string,
  newStatus: 'active' | 'suspended' | 'inactive'
): Promise<Result<ProfileRow>> {
  const { data, error } = await supabase.rpc('admin_toggle_user_status', {
    p_target_user_id: targetUserId,
    p_new_status: newStatus,
  });
  if (error) return fail(error.message);
  return ok(normalizeProfileRow(data));
}

/**
 * Create a new classroom with auto join_code generation and optional class teacher assignment.
 * Administrator-only operation executed via admin_create_classroom RPC.
 */
export async function adminCreateClassroom(params: {
  name: string;
  semester: string;
  section: string;
  academicYear: string;
  joinCode?: string;
  classTeacherId?: string;
}): Promise<Result<CreatedClassroomResult>> {
  const { data, error } = await supabase.rpc('admin_create_classroom', {
    p_name: params.name,
    p_semester: params.semester,
    p_section: params.section,
    p_academic_year: params.academicYear,
    p_join_code: params.joinCode ?? null,
    p_class_teacher_id: params.classTeacherId ?? null,
  });
  if (error) return fail(error.message);
  return ok(data as unknown as CreatedClassroomResult);
}

/**
 * Create a new subject with format validation and unique code check.
 * Administrator-only operation executed via admin_create_subject RPC.
 */
/**
 * Fetch auth user emails for profiles within the admin's authorized college tenant.
 */
export async function adminListUserEmails(): Promise<Result<Array<{ id: string; email: string }>>> {
  const { data, error } = await supabase.rpc('admin_list_user_emails');
  if (error) return fail(error.message);
  return ok((data ?? []) as Array<{ id: string; email: string }>);
}

export async function adminCreateSubject(params: {
  name: string;
  code: string;
}): Promise<Result<SubjectRow>> {
  const { data, error } = await supabase.rpc('admin_create_subject', {
    p_name: params.name,
    p_code: params.code,
  });
  if (error) return fail(error.message);
  return ok(data as SubjectRow);
}

/**
 * Update a subject's name and code (enforced via RLS for Admin, Class Teacher, and Subject Teacher).
 */
export async function updateSubject(
  subjectId: string,
  params: { name: string; code: string }
): Promise<Result<SubjectRow>> {
  const { data, error } = await supabase
    .from('subjects')
    .update({
      name: params.name.trim(),
      code: params.code.trim().toUpperCase(),
    })
    .eq('id', subjectId)
    .select('id, name, code, created_at, updated_at');

  if (error) {
    if (error.message.includes('duplicate key') || error.code === '23505') {
      return fail(`Subject code "${params.code.trim().toUpperCase()}" already exists.`);
    }
    return fail(error.message);
  }
  if (!data || data.length === 0) {
    return fail('You do not have permission to edit this subject, or the subject no longer exists.');
  }
  return ok(data[0] as SubjectRow);
}

/**
 * Delete a subject (enforced via RLS; blocked by trigger if linked to academic records).
 */
export async function deleteSubject(subjectId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase
    .from('subjects')
    .delete()
    .eq('id', subjectId)
    .select('id');

  if (error) {
    if (error.code === '23503') {
      return fail('Cannot delete this subject because it is linked to existing academic records.');
    }
    return fail(error.message);
  }
  if (!data || data.length === 0) {
    return fail('You do not have permission to delete this subject, or the subject no longer exists.');
  }
  return ok(true);
}

/**
 * Allot a subject teacher to a classroom and subject (creates pending request).
 */
export async function adminAssignSubjectTeacher(
  classroomId: string,
  subjectId: string,
  teacherId: string
): Promise<Result<SubjectTeachingRequestRow>> {
  const { data, error } = await supabase.rpc('admin_assign_subject_teacher', {
    p_classroom_id: classroomId,
    p_subject_id: subjectId,
    p_teacher_id: teacherId,
  });
  if (error) return fail(error.message);
  return ok(data as SubjectTeachingRequestRow);
}

/**
 * Remove a subject teacher assignment.
 * Administrator-only operation executed via admin_remove_subject_teacher RPC.
 */
export async function adminRemoveSubjectTeacher(
  classroomId: string,
  subjectId: string,
  teacherId: string
): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc('admin_remove_subject_teacher', {
    p_classroom_id: classroomId,
    p_subject_id: subjectId,
    p_teacher_id: teacherId,
  });
  if (error) return fail(error.message);
  return ok(Boolean(data));
}

/**
 * Fetch institutional academic configuration singleton.
 * Accessible to all authenticated users.
 */
export async function fetchAcademicConfig(): Promise<Result<AcademicConfigRow>> {
  const { data, error } = await supabase
    .from('academic_config')
    .select('*')
    .eq('id', 1)
    .single();
  if (error) return fail(error.message);
  return ok(data as AcademicConfigRow);
}

/**
 * Update academic configuration settings (attendance thresholds, semester, academic year).
 * Restricted to administrators under RLS.
 */
export async function adminUpdateAcademicConfig(
  updates: AcademicConfigUpdate
): Promise<Result<AcademicConfigRow>> {
  const { data, error } = await supabase
    .from('academic_config')
    .update(updates)
    .eq('id', 1)
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as AcademicConfigRow);
}

// ─── Announcements & Circulars ───────────────────────────────────────────────

/**
 * List announcements visible to the authenticated caller under RLS.
 * Gracefully handles 42P01 if migration 011 has not yet been applied to cloud.
 */
export async function listAnnouncements(options?: {
  classroomId?: string;
  subjectId?: string;
}): Promise<Result<AnnouncementRow[]>> {
  let query = supabase
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false });

  if (options?.classroomId) {
    query = query.eq('classroom_id', options.classroomId);
  }
  if (options?.subjectId) {
    query = query.eq('subject_id', options.subjectId);
  }

  const { data, error } = await query;
  if (error) {
    if (error.code === '42P01' || error.message?.includes('does not exist')) {
      return ok([]);
    }
    return fail(error.message);
  }
  return ok((data as AnnouncementRow[]) || []);
}

/**
 * Publish a new announcement or circular.
 * RLS enforces author role and classroom/subject authorization.
 */
export async function insertAnnouncement(
  ann: AnnouncementInsert
): Promise<Result<AnnouncementRow>> {
  const { data, error } = await supabase
    .from('announcements')
    .insert([ann])
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as AnnouncementRow);
}

/**
 * Update an existing announcement.
 * Restricted to administrators and original authors under RLS.
 */
export async function updateAnnouncement(
  id: string,
  updates: AnnouncementUpdate
): Promise<Result<AnnouncementRow>> {
  const { data, error } = await supabase
    .from('announcements')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as AnnouncementRow);
}

/**
 * Delete an announcement.
 * Restricted to administrators and original authors under RLS.
 */
export async function deleteAnnouncement(
  id: string
): Promise<Result<boolean>> {
  const { error } = await supabase
    .from('announcements')
    .delete()
    .eq('id', id);

  if (error) return fail(error.message);
  return ok(true);
}

// ─── In-App Notifications & Academic Alerts (Phase 2.2) ──────────────────────

/**
 * List in-app notifications visible to the authenticated caller under RLS.
 * Gracefully handles 42P01 if migration 012 has not yet been applied to Supabase.
 */
export async function listNotifications(options?: {
  unreadOnly?: boolean;
  limit?: number;
}): Promise<Result<NotificationRow[]>> {
  let query = supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false });

  if (options?.unreadOnly) {
    query = query.eq('is_read', false);
  }

  if (options?.limit && options.limit > 0) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;
  if (error) {
    if (error.code === '42P01' || error.message?.includes('does not exist')) {
      return ok([]);
    }
    return fail(error.message);
  }
  return ok((data as NotificationRow[]) || []);
}

/**
 * Mark a single notification as read.
 * Caller must be the recipient (or admin) under RLS.
 */
export async function markNotificationAsRead(
  id: string
): Promise<Result<NotificationRow>> {
  const { data, error } = await supabase
    .from('notifications')
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as NotificationRow);
}

/**
 * Mark all unread notifications as read for the authenticated recipient.
 */
export async function markAllNotificationsAsRead(): Promise<Result<boolean>> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user?.id) {
    return fail('Authentication required to mark notifications as read');
  }

  const { error } = await supabase
    .from('notifications')
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq('recipient_id', session.user.id)
    .eq('is_read', false);

  if (error) {
    if (error.code === '42P01' || error.message?.includes('does not exist')) {
      return ok(true);
    }
    return fail(error.message);
  }
  return ok(true);
}

/**
 * Insert a persistent academic alert or in-app notification.
 * Protected by role-based RLS on public.notifications.
 */
export async function insertNotification(
  notif: NotificationInsert
): Promise<Result<NotificationRow>> {
  const { data, error } = await supabase
    .from('notifications')
    .insert([notif])
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as NotificationRow);
}

/**
 * Delete / dismiss a notification.
 * Restricted to administrators and recipient under RLS.
 */
export async function deleteNotification(
  id: string
): Promise<Result<boolean>> {
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('id', id);

  if (error) return fail(error.message);
  return ok(true);
}

// ─── Persistent Assignments & Submissions (Phase 2.3) ────────────────────────

export interface ListAssignmentsFilter {
  classroomId?: string;
  subjectId?: string;
  collegeId?: string;
}

/**
 * List persistent assignments visible to the caller per RLS.
 * Handles missing table (42P01) gracefully.
 */
export async function listPersistentAssignments(
  filter?: ListAssignmentsFilter
): Promise<Result<PersistentAssignmentRow[]>> {
  let query = supabase
    .from('assignments')
    .select('*')
    .order('due_date', { ascending: true });

  if (filter?.classroomId) {
    query = query.eq('classroom_id', filter.classroomId);
  }
  if (filter?.subjectId) {
    query = query.eq('subject_id', filter.subjectId);
  }
  if (filter?.collegeId && filter.collegeId !== 'all') {
    query = query.or(`college_id.eq.${filter.collegeId},college_id.eq.all,college_id.is.null`);
  }

  const { data, error } = await query;

  if (error) {
    if (error.code === '42P01') {
      return ok([] as PersistentAssignmentRow[]);
    }
    return fail(error.message);
  }

  return ok((data ?? []) as PersistentAssignmentRow[]);
}

/**
 * Create a new assignment.
 * Caller must be authorized (admin, or assigned class/subject teacher).
 */
export async function insertPersistentAssignment(
  payload: PersistentAssignmentInsert
): Promise<Result<PersistentAssignmentRow>> {
  const { data, error } = await supabase
    .from('assignments')
    .insert([payload])
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as PersistentAssignmentRow);
}

/**
 * Update an assignment (title, instructions, due_date, max_marks, status, etc.).
 */
export async function updatePersistentAssignment(
  assignmentId: string,
  updates: PersistentAssignmentUpdate
): Promise<Result<PersistentAssignmentRow>> {
  const { data, error } = await supabase
    .from('assignments')
    .update(updates)
    .eq('id', assignmentId)
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as PersistentAssignmentRow);
}

/**
 * Delete an assignment.
 */
export async function deletePersistentAssignment(
  assignmentId: string
): Promise<Result<boolean>> {
  const { error } = await supabase
    .from('assignments')
    .delete()
    .eq('id', assignmentId);

  if (error) return fail(error.message);
  return ok(true);
}

/**
 * List submissions for an assignment or for the student caller.
 */
export async function listAssignmentSubmissions(
  assignmentId?: string,
  studentId?: string
): Promise<Result<AssignmentSubmissionRow[]>> {
  let query = supabase
    .from('assignment_submissions')
    .select('*')
    .order('submitted_at', { ascending: false });

  if (assignmentId) {
    query = query.eq('assignment_id', assignmentId);
  }
  if (studentId) {
    query = query.eq('student_id', studentId);
  }

  const { data, error } = await query;

  if (error) {
    if (error.code === '42P01') {
      return ok([] as AssignmentSubmissionRow[]);
    }
    return fail(error.message);
  }

  return ok((data ?? []) as AssignmentSubmissionRow[]);
}

/**
 * Submit or update a student assignment submission.
 */
export async function submitStudentAssignment(
  payload: AssignmentSubmissionInsert
): Promise<Result<AssignmentSubmissionRow>> {
  // Try upsert on (assignment_id, student_id)
  const { data, error } = await supabase
    .from('assignment_submissions')
    .upsert([payload], { onConflict: 'assignment_id,student_id' })
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as AssignmentSubmissionRow);
}

/**
 * Grade a student assignment submission (teachers/admin only).
 */
export async function gradeAssignmentSubmission(
  submissionId: string,
  marksObtained: number,
  feedback?: string
): Promise<Result<AssignmentSubmissionRow>> {
  const updates: AssignmentSubmissionUpdate = {
    marks_obtained: marksObtained,
    feedback: feedback ?? null,
  };

  const { data, error } = await supabase
    .from('assignment_submissions')
    .update(updates)
    .eq('id', submissionId)
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as AssignmentSubmissionRow);
}

// ─── Supabase Storage for Assignments & Submissions ──────────────────────────

/**
 * Upload an assignment attachment file (instructions, brief, dataset, template).
 * Returns the storage path.
 */
export async function uploadAssignmentAttachment(
  assignmentId: string,
  file: File
): Promise<Result<{ path: string; fullPath: string }>> {
  const fileExt = file.name.split('.').pop();
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
  const filePath = `attachments/${assignmentId}/${Date.now()}_${sanitizedName}`;

  const { data, error } = await supabase.storage
    .from('assignments')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: true,
    });

  if (error) return fail(error.message);
  return ok({ path: data.path, fullPath: data.fullPath });
}

/**
 * Upload a student submission file (solution, zip, pdf, code).
 * Returns the storage path.
 */
export async function uploadSubmissionFile(
  assignmentId: string,
  studentId: string,
  file: File
): Promise<Result<{ path: string; fullPath: string }>> {
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
  const filePath = `submissions/${assignmentId}/${studentId}/${Date.now()}_${sanitizedName}`;

  const { data, error } = await supabase.storage
    .from('assignments')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: true,
    });

  if (error) return fail(error.message);
  return ok({ path: data.path, fullPath: data.fullPath });
}

/**
 * Create a signed download URL for an assignment file or student submission.
 */
export async function getAssignmentFileUrl(
  path: string,
  expiresInSeconds: number = 3600
): Promise<Result<string>> {
  const { data, error } = await supabase.storage
    .from('assignments')
    .createSignedUrl(path, expiresInSeconds);

  if (error) return fail(error.message);
  return ok(data.signedUrl);
}

// ─── Phase 6: College Management Workflows ────────────────────────────────────

/**
 * List all authorized weekly timetable entries across classrooms (RLS-scoped).
 */
export async function listTimetables(): Promise<Result<TimetableRow[]>> {
  const { data, error } = await supabase
    .from('timetables')
    .select('*')
    .order('day_of_week', { ascending: true })
    .order('period_number', { ascending: true });

  if (error) return fail(error.message);
  return ok((data as TimetableRow[]) ?? []);
}

/**
 * List weekly timetable entries for a specific classroom.
 */
export async function listClassroomTimetable(
  classroomId: string
): Promise<Result<TimetableRow[]>> {
  const { data, error } = await supabase
    .from('timetables')
    .select('*')
    .eq('classroom_id', classroomId)
    .order('period_number', { ascending: true });

  if (error) return fail(error.message);
  return ok((data as TimetableRow[]) ?? []);
}

/**
 * Upsert a timetable schedule entry (inserts or updates on conflict).
 */
export async function upsertTimetableRecord(
  record: TimetableInsert
): Promise<Result<TimetableRow>> {
  const { data, error } = await supabase
    .from('timetables')
    .upsert(record as any, {
      onConflict: 'classroom_id,day_of_week,period_number',
    })
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as TimetableRow);
}

/**
 * Delete a timetable entry by id.
 */
export async function deleteTimetableRecord(
  id: string
): Promise<Result<boolean>> {
  const { error } = await supabase
    .from('timetables')
    .delete()
    .eq('id', id);

  if (error) return fail(error.message);
  return ok(true);
}

/**
 * Transfer a student to a different classroom section (RPC).
 */
export async function transferStudentClassroom(
  studentId: string,
  targetClassroomId: string
): Promise<Result<{ success: boolean; new_semester: number; new_section: string }>> {
  const { data, error } = await supabase.rpc('transfer_student_classroom', {
    p_student_id: studentId,
    p_target_classroom_id: targetClassroomId,
  });

  if (error) return fail(error.message);
  return ok(data as any);
}

/**
 * Bulk promote classroom students to the next semester (RPC).
 */
export async function adminPromoteClassroomStudents(
  sourceClassroomId: string,
  targetSemester: number,
  targetClassroomId?: string
): Promise<Result<{ success: boolean; promoted_count: number }>> {
  const { data, error } = await supabase.rpc('admin_promote_classroom_students', {
    p_source_classroom_id: sourceClassroomId,
    p_target_semester: targetSemester,
    p_target_classroom_id: targetClassroomId || null,
  });

  if (error) return fail(error.message);
  return ok(data as any);
}

/**
 * Update student profile with guardian and contact preferences.
 */
export async function updateStudentProfileExtended(
  targetUserId: string,
  updates: {
    phone?: string;
    displayName?: string;
    guardianName?: string;
    guardianPhone?: string;
    guardianEmail?: string;
    guardianRelation?: string;
    preferredContactMethod?: string;
    guardianAlertThreshold?: number;
  }
): Promise<Result<ProfileRow>> {
  const { data, error } = await (supabase.from('profiles') as any)
    .update({
      phone: updates.phone ?? undefined,
      display_name: updates.displayName ?? undefined,
      guardian_name: updates.guardianName ?? undefined,
      guardian_phone: updates.guardianPhone ?? undefined,
      guardian_email: updates.guardianEmail ?? undefined,
      guardian_relation: updates.guardianRelation ?? undefined,
      preferred_contact_method: (updates.preferredContactMethod as any) ?? undefined,
      guardian_alert_threshold: updates.guardianAlertThreshold ?? undefined,
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetUserId)
    .select()
    .single();

  if (error) return fail(error.message);
  return ok(data as ProfileRow);
}

// ─── Per-Subject Assessment Configurations ────────────────────────────────────

export async function listSubjectAssessmentConfigs(
  classroomId?: string
): Promise<Result<import('./types').SubjectAssessmentConfigRow[]>> {
  let query = supabase
    .from('subject_assessment_configs')
    .select('*');
  if (classroomId) {
    query = query.eq('classroom_id', classroomId);
  }
  const { data, error } = await query;
  if (error) {
    if (error.code === '42P01') {
      return ok([]);
    }
    return fail(error.message);
  }
  return ok((data ?? []) as import('./types').SubjectAssessmentConfigRow[]);
}

export async function upsertSubjectAssessmentConfig(
  params: import('./types').SubjectAssessmentConfigInsert
): Promise<Result<import('./types').SubjectAssessmentConfigRow>> {
  const { data, error } = await supabase
    .from('subject_assessment_configs')
    .upsert(
      {
        ...params,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'classroom_id,subject_id' }
    )
    .select('*')
    .single();
  if (error) return fail(error.message);
  return ok(data as import('./types').SubjectAssessmentConfigRow);
}

export async function deleteSubjectAssessmentConfig(
  classroomId: string,
  subjectId: string
): Promise<Result<void>> {
  const { error } = await supabase
    .from('subject_assessment_configs')
    .delete()
    .eq('classroom_id', classroomId)
    .eq('subject_id', subjectId);
  if (error) return fail(error.message);
  return ok(undefined);
}



