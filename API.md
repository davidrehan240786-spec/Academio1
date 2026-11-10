# Academio — API Specification & Service Contracts

## 1. Overview & Architecture

Academio interacts with backend services through **typed client wrappers** residing in `src/lib/supabase/`:
- **`auth.ts`**: GoTrue authentication endpoints, session watchers, email verification, and role resolution.
- **`api.ts`**: PostgREST data querying and PostgreSQL Stored Procedures / Remote Procedure Calls (RPC).

All API methods follow a deterministic return shape using the `Result<T>` and `AuthResult<T>` patterns to ensure error handling is explicit and predictable.

```typescript
export interface Result<T> {
  data: T | null;
  error: string | null;
}

export interface AuthResult<T = void> {
  data: T | null;
  error: string | null;
  errorDetails?: { message: string; code?: string; status?: number } | null;
  requiresEmailConfirmation?: boolean;
}
```

---

## 2. Authentication APIs (`src/lib/supabase/auth.ts`)

### 2.1 `signUp(email, password, displayName, department?, identifier?, extra?: SignUpExtraFields)`
- **Method**: `supabase.auth.signUp()`
- **Parameters**:
  - `email`: string (trimmed)
  - `password`: string
  - `displayName`: string
  - `department`: string (optional, e.g. `'Computer Science and Engineering (CSE)'`)
  - `identifier`: string (optional, student USN or roll number)
  - `extra`: object (optional, `{ phone?: string; semester?: number; section?: string; college?: string; usn?: string }`)
- **Behavior**:
  - Invokes GoTrue signup with user metadata (`display_name`, `department`, `identifier`, `usn`, `phone`, `semester`, `section`, `college`).
  - Sets `emailRedirectTo: window.location.origin`.
  - Database trigger `handle_new_auth_user()` creates row in `public.profiles` with `role = 'student'`, extracting and normalizing USN, mobile number, semester, section, and department.
  - If Supabase project requires email confirmation, returns `requiresEmailConfirmation = true` when `data.session` is null.
- **Returns**: `Promise<AuthResult<AuthUser>>`

### 2.2 `signIn(email, password)`
- **Method**: `supabase.auth.signInWithPassword()`
- **Parameters**: `email` (string), `password` (string)
- **Behavior**:
  - Trims email. Password-authenticates against GoTrue.
  - On error, captures `status` (e.g. 400), `code` (e.g. `'email_not_confirmed'`, `'invalid_credentials'`), and message without exposing secrets.
  - On success, fetches profile via `fetchProfile(user.id)`.
- **Returns**: `Promise<AuthResult<AuthUser>>`

### 2.3 `signOut()`
- **Method**: `supabase.auth.signOut()`
- **Behavior**: Clears cloud session and local storage tokens.
- **Returns**: `Promise<AuthResult<void>>`

### 2.4 `getCurrentUser()`
- **Method**: `supabase.auth.getSession()` + `fetchProfile()`
- **Returns**: `Promise<AuthUser | null>`

### 2.5 `fetchProfile(userId)`
- **Method**: `supabase.from('profiles').select('id, display_name, avatar_url, role, department, usn, phone, college, semester, section, created_at, updated_at').eq('id', userId).single()`
- **Returns**: `Promise<ProfileRow | null>`

### 2.6 `updateMyProfile(updates)`
- **Method**: `supabase.from('profiles').update(updates).eq('id', user.id).select(...)`
- **Parameters**: `updates: ProfileUpdates` (`display_name`, `avatar_url`, `department`, `usn`, `phone`, `college`, `semester`, `section`)
- **Behavior**: Persists permitted fields for the authenticated user. Prohibited role escalations or changes to verified USNs are rejected by database triggers.
- **Returns**: `Promise<AuthResult<ProfileRow>>`

### 2.7 `resendVerificationEmail(email)`
- **Method**: `supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo } })`
- **Parameters**: `email`: string
- **Returns**: `Promise<{ success: boolean; error?: string }>`

### 2.8 `getMyRole()`
- **Method**: `supabase.rpc('current_app_role')` or profile query fallback.
- **Returns**: `Promise<UserRole>`

---

## 3. Profiles APIs (`src/lib/supabase/api.ts`)

| Function | Parameters | Description | RLS Restriction |
| :--- | :--- | :--- | :--- |
| `getProfile(profileId)` | `profileId: string` | Fetch single profile by UUID with all metadata | Subject to `can_view_profile` |
| `listProfiles()` | *None* | List profiles visible to current user | Admin views all; teachers view enrolled |
| `listProfilesByRole(role)` | `role: UserRole` | List profiles by specific role | Admin only |
| `updateProfile(profileId, updates)` | `profileId: string, updates: ProfileUpdates` | Update permitted user profile metadata | Self or Admin |
| `updateMyProfile(updates)` | `updates: StudentProfileUpdates` | Student self-service update (`display_name`, `phone`, initial `usn`) | Self (`auth.uid()`) |
| `adminUpdateProfile(targetUserId, updates)` | `targetUserId: string, updates: AdminProfileUpdates` | Update institutional fields (`college`, `department`, `semester`, `section`, `usn`, `role`) via RPC | Admin only (`current_app_role() = 'admin'`) |
| `adminUpdateUserRole(targetUserId, newRole)` | `targetUserId: string, newRole: UserRole` | Update user role directly via dedicated admin RPC | Admin only (`current_app_role() = 'admin'`) |

---

## 4. Classrooms & Subjects APIs

### 4.1 Classrooms
- **`listActiveClassrooms()`**:
  Queries the sanitized public view `classrooms_public`. Does not expose `join_code`.
- **`getClassroom(classroomId)`**:
  Fetches classroom record including `join_code`. Accessible only to Admins and assigned Class Teachers.
- **`createClassroom(classroom)`**:
  Inserts row into `public.classrooms` with unique `join_code`. (Admin only).
- **`updateClassroom(classroomId, updates)`**:
  Modifies classroom metadata or status (`active` / `inactive`). (Admin only).

### 4.2 Subjects
- **`listSubjects()`**:
  Returns all academic courses from `public.subjects` ordered by `name`.
- **`getSubject(subjectId)`**:
  Fetches course details by UUID.
- **`createSubject(subject)`**:
  Inserts course record into `public.subjects`. (Admin only).

---

## 5. Faculty Assignments & Enrollment APIs

### 5.1 Teacher Assignments
- **`assignClassTeacher(classroomId, teacherId)`**:
  Inserts into `public.class_teacher_assignments`. (Admin only).
- **`removeClassTeacherAssignment(classroomId, teacherId)`**:
  Deletes mapping from `public.class_teacher_assignments`. (Admin only).
- **`assignSubjectTeacher(classroomId, subjectId, teacherId)`**:
  Upserts into `public.subject_teacher_assignments`. (Admin or Class Teacher).
- **`removeSubjectTeacherAssignment(classroomId, subjectId, teacherId)`**:
  Deletes subject instructor mapping. (Admin or Class Teacher).
- **`listClassTeacherAssignments()`**:
  Returns all classroom-teacher coordinator mappings.
- **`listSubjectTeacherAssignments()`**:
  Returns all subject allocations across classrooms.

### 5.2 Student Enrollments
- **`addEnrollment(classroomId, studentId)`**:
  Enrolls student into classroom roster `public.student_enrollments`. (Admin or Class Teacher).
- **`removeEnrollment(classroomId, studentId)`**:
  Removes student from classroom roster `public.student_enrollments`. (Admin or Class Teacher).
- **`listEnrollments(classroomId)`**:
  Returns enrollment records for a specified classroom section.
- **`listEnrolledStudents(classroomId)`**:
  Returns student profiles enrolled in a specified classroom.

---

## 6. Classroom Join RPCs (Secure Remote Procedures)

### 6.1 `requestClassroomJoin(joinCode)`
- **RPC Function**: `request_classroom_join(code text)`
- **Caller Context**: Authenticated Student.
- **Security**: The client passes the secret join code; PostgreSQL validates it against `public.classrooms.join_code`. The join code itself is never exposed to the client.
- **Responses**:
  ```json
  // Success:
  { "success": true, "message": "Join request submitted successfully.", "request_id": "uuid" }
  // Error:
  { "success": false, "message": "Invalid join code." }
  { "success": false, "message": "Already enrolled in this classroom." }
  ```

### 6.2 `respondToJoinRequest(requestId, action)`
- **RPC Function**: `respond_to_join_request(req_id uuid, new_status text)`
- **Caller Context**: Authenticated Class Teacher assigned to the target classroom.
- **Parameters**: `req_id: string`, `new_status: 'approved' | 'rejected'`
- **Behavior**:
  - Updates `join_requests.status` and sets `responded_at = now()`.
  - If approved, automatically executes `INSERT INTO public.student_enrollments (classroom_id, student_id)`.
- **Responses**:
  ```json
  { "success": true, "message": "Request approved and student enrolled." }
  ```

---

## 7. Attendance & Academic Assessment APIs

### 7.1 Attendance Records
- **`recordAttendance(records: AttendanceRecordInsert[])`**:
  Performs batch upsert into `public.attendance_records`. Enforces `(classroom_id, subject_id, date_attended, student_id)` uniqueness.
- **`listClassroomAttendance(classroomId)`**:
  Fetches all attendance records for a classroom section (`public.attendance_records`). (Class Teacher or Admin).
- **`getAttendanceForClassroom(classroomId, subjectId?, date?)`**:
  Fetches attendance ledger for a section.
- **`getAttendanceForStudent(studentId, classroomId?)`**:
  Fetches personal attendance ledger for an individual student.

### 7.2 Internal Assessment (CIE / IA) Marks
- **`recordIAMarks(records: IAMarkInsert[])`**:
  Upserts evaluation scores into `public.ia_marks`. Enforces ceiling checks (`marks_obtained <= max_marks`).
- **`listClassroomIAMarks(classroomId)`**:
  Fetches all internal assessment marks recorded for a classroom section (`public.ia_marks`). (Class Teacher or Admin).
- **`getIAMarksForClassroom(classroomId, subjectId?)`**:
  Returns all internal marks for a classroom.
- **`getIAMarksForStudent(studentId, classroomId?)`**:
  Returns personal IA marks report for the student.

### 7.3 Coursework / Assignment Marks
- **`recordAssignmentMarks(records: AssignmentMarkInsert[])`**:
  Upserts assignment grades into `public.assignment_marks`.
- **`listClassroomAssignmentMarks(classroomId)`**:
  Fetches all assignment evaluation marks recorded for a classroom section (`public.assignment_marks`). (Class Teacher or Admin).
- **`getAssignmentMarksForClassroom(classroomId, subjectId?)`**:
  Returns all assignment scores for a classroom section.
- **`getAssignmentMarksForStudent(studentId)`**:
  Returns personal assignment scores for a student.

---

## 8. Audit Logs & System Relational APIs

### 8.1 System Audit Trail (`public.audit_logs`)
- **`listAuditLogs()`**:
  - **Method**: `supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200)`
  - **Caller Context**: Authenticated Administrator (`current_app_role() = 'admin'`).
  - **Behavior**: Retrieves real chronological records of administrative events. In demo mode or if the table is not yet migrated, safely returns empty array without throwing unhandled exceptions.
  - **Returns**: `Promise<Result<AuditLogRow[]>>`
- **`logAuditEvent({ action, targetResource, details, status? })` / `insertAuditLog(...)`**:
  - **Method**: `supabase.rpc('log_audit_event', { p_action, p_target_resource, p_details, p_status })`
  - **Caller Context**: Authenticated Administrator (`current_app_role() = 'admin'`).
  - **Behavior**: Invokes the secure database-side `log_audit_event` RPC. Direct client `INSERT` is blocked. Non-administrators are rejected with an access denied error. The action is validated against an explicit whitelist of approved administrative operations. The database derives `performed_by` from `auth.uid()` and performer name from `public.profiles`. Client-supplied identity fields are completely ignored.
  - **Returns**: `Promise<Result<AuditLogRow>>`

### 8.2 Live Relational Query Helpers
- **`listAllSubjectTeacherAssignments()`**:
  - **Method**: `supabase.from('subject_teacher_assignments').select('classroom_id, subject_id, teacher_id')`
  - **Caller Context**: Authenticated Administrator / Faculty.
  - **Behavior**: Retrieves all subject teacher mappings across all classrooms for relational joins in the Admin dashboard.
  - **Returns**: `Promise<Result<SubjectTeacherAssignmentRow[]>>`
- **`listAllEnrollments()`**:
  - **Method**: `supabase.from('student_enrollments').select('classroom_id, student_id, enrolled_at')`
  - **Caller Context**: Authenticated Administrator / Faculty.
  - **Behavior**: Retrieves all student enrollment associations to compute real enrollment counts per section without mock fallbacks.
  - **Returns**: `Promise<Result<StudentEnrollmentRow[]>>`

---

## 9. Academic Correction Requests & Dispute APIs (`src/lib/supabase/api.ts`)

### 9.1 `submitCorrectionRequest(record: CorrectionRequestInsert)`
- **Method**: `supabase.from('correction_requests').insert([record]).select().single()`
- **Caller Context**: Authenticated Student (`current_app_role() = 'student'`).
- **Safeguards Enforced by DB**:
  - `student_id = auth.uid()`.
  - Student must be actively enrolled in `classroom_id`.
  - Subject must belong to `classroom_id` (via `subject_teacher_assignments`).
  - `status` forced to `'pending'`; review fields must be `NULL`.
- **Returns**: `Promise<Result<CorrectionRequestRow>>`

### 9.2 `listStudentCorrectionRequests(studentId: string)`
- **Method**: `supabase.from('correction_requests').select('..., subjects(...), classrooms(...)').eq('student_id', studentId).order('created_at', { ascending: false })`
- **Caller Context**: Authenticated Student (`student_id = auth.uid()`).
- **Behavior**: Fetches chronological correction tickets submitted by the calling student with course and class metadata.
- **Returns**: `Promise<Result<any[]>>`

### 9.3 `listSubjectTeacherCorrectionRequests(params?: { classroomId?: string; subjectId?: string })`
- **Method**: `supabase.from('correction_requests').select('..., subjects(...), classrooms(...), profiles(...)').order('created_at', { ascending: false })`
- **Caller Context**: Authenticated Subject Teacher (`is_subject_teacher_of(classroom_id, subject_id)`).
- **Behavior**: RLS scopes results strictly to classrooms and subjects assigned to the logged-in teacher. Includes student profile (name, USN) for verification.
- **Returns**: `Promise<Result<any[]>>`

### 9.4 `respondToCorrectionRequest(requestId: string, decision: 'approved' | 'rejected', note: string)`
- **Method**: `supabase.rpc('respond_to_correction_request', { p_request_id, p_decision, p_note })`
- **Caller Context**: Authenticated Subject Teacher (`is_subject_teacher_of(...)`) or Admin.
- **Safeguards Enforced by RPC**:
  - `p_note` must be non-empty (`trim(p_note) != ''`).
  - Request must be currently `status = 'pending'` (`FOR UPDATE` lock prevents concurrent processing).
  - Caller must teach the specific course/classroom of the dispute.
  - Updates dispute record only: sets `status`, `reviewed_by = auth.uid()`, `reviewed_at = now()`, `resolution_note`. Does NOT mutate attendance or marks ledgers automatically.
- **Returns**: `Promise<Result<void>>`

### 9.5 `listClassroomSubjectsForStudent(classroomId: string)`
- **Method**: `supabase.from('subject_teacher_assignments').select('classroom_id, subject_id, teacher_id, subjects(id, code, name)').eq('classroom_id', classroomId)`
- **Caller Context**: Authenticated Student enrolled in `classroom_id`.
- **Behavior**: Enables enrolled students to query the exact course subjects offered in their classroom section to populate dispute selection dropdowns.
- **Returns**: `Promise<Result<any[]>>`


