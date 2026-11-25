# Academio — Database Architecture & Schema Specification

## 1. Overview & Database Engine

Academio utilizes **PostgreSQL 15+** managed on **Supabase Cloud**. The database enforces institutional role boundaries, referential integrity, and data isolation at the engine level through Row-Level Security (RLS), custom PL/pgSQL security functions, and automated triggers.

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    auth_users ||--|| profiles : "extends (1:1)"
    profiles ||--o{ class_teacher_assignments : "assigned as class teacher"
    profiles ||--o{ subject_teacher_assignments : "assigned as subject teacher"
    profiles ||--o{ student_enrollments : "enrolled as student"
    profiles ||--o{ join_requests : "submits join request"
    profiles ||--o{ attendance_records : "attends or records"
    profiles ||--o{ ia_marks : "receives or records"
    profiles ||--o{ assignment_marks : "receives or records"

    classrooms ||--o{ class_teacher_assignments : "managed by"
    classrooms ||--o{ subject_teacher_assignments : "delivers subjects"
    classrooms ||--o{ student_enrollments : "contains students"
    classrooms ||--o{ join_requests : "receives requests"
    classrooms ||--o{ attendance_records : "holds sessions"
    classrooms ||--o{ ia_marks : "evaluates IA"
    classrooms ||--o{ assignment_marks : "evaluates assignments"

    subjects ||--o{ subject_teacher_assignments : "taught in"
    subjects ||--o{ attendance_records : "tracked in"
    subjects ||--o{ ia_marks : "tested in"
    subjects ||--o{ assignment_marks : "graded in"
    subjects ||--o{ assignments : "coursework assigned in"

    classrooms ||--o{ assignments : "assigned to"
    assignments ||--o{ assignment_submissions : "submitted for"
    profiles ||--o{ assignment_submissions : "submitted by"
    profiles ||--o{ notifications : "receives"
    profiles ||--o{ announcements : "authored by"
```

---

## 3. Table Catalog & Column Definitions

### 3.1 `public.profiles`
Extends `auth.users` with application metadata and role governance.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, FK -> `auth.users.id` ON DELETE CASCADE | Matches Supabase Auth user ID |
| `display_name` | `text` | NOT NULL | User's full institutional name |
| `avatar_url` | `text` | NULLABLE | Profile picture URL |
| `role` | `text` | NOT NULL, DEFAULT `'student'`, CHECK IN (`admin`, `class_teacher`, `subject_teacher`, `student`) | Authoritative institutional role |
| `department` | `text` | NULLABLE (Added in Migration 002) | Engineering department (CSE, ECE, etc.) |
| `usn` | `text` | NULLABLE, UNIQUE INDEX, CHECK (length between 3 and 25) | University Seat Number (VTU format, immutable once set) |
| `phone` | `text` | NULLABLE, CHECK (length between 7 and 20) | Contact mobile number |
| `college` | `text` | DEFAULT `'RV College of Engineering'` | Institutional campus affiliation |
| `semester` | `integer`| NULLABLE, CHECK (`semester >= 1 AND semester <= 10`) | Student current semester |
| `section` | `text` | NULLABLE | Student class section (e.g. 'A', 'B') |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Record creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Timestamp of last record update |

### 3.2 `public.classrooms`
Represents institutional sections (e.g., 5th Sem CSE - Section A).
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Classroom identifier |
| `name` | `text` | NOT NULL | Full section label |
| `semester` | `text` | NOT NULL | Academic semester (e.g. '5') |
| `section` | `text` | NOT NULL | Section identifier (e.g. 'A') |
| `academic_year` | `text` | NOT NULL | Cohort cycle (e.g. '2025-2026') |
| `join_code` | `text` | NOT NULL, UNIQUE | Secret alphanumeric join code |
| `status` | `text` | NOT NULL, DEFAULT `'active'`, CHECK IN (`active`, `inactive`) | Lifecycle state |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Update timestamp |

### 3.3 `public.subjects`
Academic courses offered across curricula.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Subject identifier |
| `name` | `text` | NOT NULL | Official course title |
| `code` | `text` | NOT NULL, UNIQUE | Course code (e.g. '21CS51') |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Update timestamp |

### 3.4 `public.class_teacher_assignments`
Maps Class Teachers to their designated classroom section.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `classroom_id` | `uuid` | FK -> `classrooms.id` ON DELETE CASCADE | Target section |
| `teacher_id` | `uuid` | FK -> `profiles.id` ON DELETE CASCADE | Faculty profile |
| `assigned_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Assignment timestamp |
| *Composite PK* | `(classroom_id, teacher_id)` | PRIMARY KEY | Enforces unique assignment |

### 3.5 `public.subject_teacher_assignments`
Allocates subject delivery within a classroom section to specific teachers.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `classroom_id` | `uuid` | FK -> `classrooms.id` ON DELETE CASCADE | Target classroom |
| `subject_id` | `uuid` | FK -> `subjects.id` ON DELETE CASCADE | Target course |
| `teacher_id` | `uuid` | FK -> `profiles.id` ON DELETE CASCADE | Assigned instructor |
| `assigned_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Allocation timestamp |
| *Composite PK* | `(classroom_id, subject_id, teacher_id)` | PRIMARY KEY | Unique mapping |

### 3.6 `public.student_enrollments`
Confirmed active roster of students belonging to a classroom.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `classroom_id` | `uuid` | FK -> `classrooms.id` ON DELETE CASCADE | Classroom section |
| `student_id` | `uuid` | FK -> `profiles.id` ON DELETE CASCADE | Enrolled student profile |
| `enrolled_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Enrollment timestamp |
| *Composite PK* | `(classroom_id, student_id)` | PRIMARY KEY | Prevents double enrollment |

### 3.7 `public.join_requests`
Audit queue for student-initiated classroom enrollment requests.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Request tracking ID |
| `classroom_id` | `uuid` | FK -> `classrooms.id` ON DELETE CASCADE | Classroom applied for |
| `student_id` | `uuid` | FK -> `profiles.id` ON DELETE CASCADE | Student applicant |
| `status` | `text` | NOT NULL, DEFAULT `'pending'`, CHECK IN (`pending`, `approved`, `rejected`) | State of request |
| `requested_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Submission time |
| `responded_at` | `timestamptz` | NULLABLE | Resolution timestamp |
| *Unique* | `(classroom_id, student_id)` | UNIQUE CONSTRAINT | One request per student/class |

### 3.8 `public.attendance_records`
Granular period-level student attendance records.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Attendance entry ID |
| `classroom_id` | `uuid` | FK -> `classrooms.id` ON DELETE CASCADE | Section where session occurred |
| `subject_id` | `uuid` | FK -> `subjects.id` ON DELETE RESTRICT | Course being taught |
| `date_attended` | `date` | NOT NULL | Date of academic session |
| `student_id` | `uuid` | FK -> `profiles.id` ON DELETE CASCADE | Student whose presence is marked |
| `present` | `boolean` | NOT NULL | True = Present, False = Absent |
| `recorded_by` | `uuid` | FK -> `profiles.id` ON DELETE SET NULL | Faculty who took attendance |
| `recorded_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | System submission timestamp |
| *Unique* | `(classroom_id, subject_id, date_attended, student_id)` | UNIQUE | Max 1 entry per student/subject/day |

### 3.9 `public.ia_marks`
Continuous Internal Evaluation (CIE / IA) scores.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Mark record ID |
| `classroom_id` | `uuid` | FK -> `classrooms.id` ON DELETE CASCADE | Section |
| `subject_id` | `uuid` | FK -> `subjects.id` ON DELETE RESTRICT | Subject evaluated |
| `assessment_type`| `text` | NOT NULL, CHECK IN (`IA-1`, `IA-2`, `IA-3`, `Lab Test`) | Test milestone |
| `student_id` | `uuid` | FK -> `profiles.id` ON DELETE CASCADE | Student evaluated |
| `marks_obtained` | `numeric(5,2)`| NOT NULL, CHECK (`marks_obtained >= 0`) | Score achieved |
| `max_marks` | `numeric(5,2)`| NOT NULL, CHECK (`max_marks > 0`) | Total available score |
| `recorded_by` | `uuid` | FK -> `profiles.id` ON DELETE SET NULL | Evaluator faculty ID |
| `recorded_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Entry timestamp |
| *Unique* | `(classroom_id, subject_id, assessment_type, student_id)` | UNIQUE | One score per assessment milestone |

### 3.10 `public.assignment_marks`
Continuous evaluation scores for assignments and coursework.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Assignment entry ID |
| `classroom_id` | `uuid` | FK -> `classrooms.id` ON DELETE CASCADE | Section |
| `subject_id` | `uuid` | FK -> `subjects.id` ON DELETE RESTRICT | Course |
| `assignment_title`| `text`| NOT NULL | Title of the assignment |
| `student_id` | `uuid` | FK -> `profiles.id` ON DELETE CASCADE | Student graded |
| `marks_obtained` | `numeric(5,2)`| NOT NULL, CHECK (`marks_obtained >= 0`) | Marks awarded |
| `max_marks` | `numeric(5,2)`| NOT NULL, CHECK (`max_marks > 0`) | Assignment maximum marks |
| `recorded_by` | `uuid` | FK -> `profiles.id` ON DELETE SET NULL | Grader faculty ID |
| `recorded_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Grading timestamp |
| *Unique* | `(classroom_id, subject_id, assignment_title, student_id)` | UNIQUE | One grade per assignment title |

### 3.11 `public.audit_logs`
Chronological, append-only institutional event audit trail for administrative actions, role updates, and system configuration.
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Audit event ID |
| `action` | `text` | NOT NULL | Action name (e.g., `'Role Updated'`) |
| `target_resource` | `text` | NOT NULL | Resource or user affected |
| `details` | `text` | NOT NULL | Human-readable event description |
| `performed_by` | `uuid` | FK -> `profiles.id` ON DELETE SET NULL | Performing user ID (`auth.uid()`) |
| `performer_name` | `text` | NOT NULL, DEFAULT `'Administrator'` | Display name of the performer |
| `performer_role` | `text` | NOT NULL, DEFAULT `'admin'` | Role of the performer |
| `status` | `text` | NOT NULL, DEFAULT `'info'`, CHECK (`status IN ('success', 'warning', 'info', 'error')`) | Event status outcome |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Immutable event timestamp |

- **Security & RLS Policies**:
  - `audit_logs_select_admin`: Only administrators (`current_app_role() = 'admin'`) can query audit records.
  - **Zero Direct Client Inserts**: All direct `INSERT`, `UPDATE`, `DELETE`, and `TRUNCATE` privileges are revoked from `PUBLIC`, `anon`, and `authenticated` roles to guarantee complete append-only immutability.
  - **Trusted Server-Side Logging**: All audit writes occur strictly through trusted `SECURITY DEFINER` routines:
    1. `public.log_audit_event(action, target_resource, details, status)`: Strictly restricted to verified administrators (`current_app_role() = 'admin'`). Validates actions against an explicit whitelist of approved administrative events. Derives performer UUID from `auth.uid()` and performer name from `public.profiles`. Non-administrators and arbitrary actions are rejected.
    2. Automated database triggers:
       - `trg_audit_profile_role_change`: Audits role transitions on `public.profiles`.
       - `trg_audit_class_teacher_assignment`: Audits mentor assignment additions and removals on `public.class_teacher_assignments`.
       - `trg_audit_join_request_decision`: Audits class admission decisions on `public.join_requests`.
       - When `auth.uid()` is present, authentic actor details are preserved from `public.profiles`. If `auth.uid()` is NULL (e.g. background job, console query, or migration), the actor is recorded as `'System'` with `performer_role = 'system'` rather than falsely attributing the event.

---

## 4. Views & Public Exposure

### `public.classrooms_public`
- **Purpose**: Exposes non-sensitive classroom section data so students and faculty can discover active classes without revealing private `join_code` strings.
- **Security Mode**: Configured with `WITH (security_invoker = false)` (Migration 003) to run under the view owner's security context, avoiding recursive table RLS overhead.
- **Grants**: Granted `SELECT` to both `anon` and `authenticated` roles.
- **Columns Exposed**: `id`, `name`, `semester`, `section`, `academic_year`, `status`, `created_at`, `updated_at`.

---

## 5. Security Functions & Stored Procedures

All functions use `SECURITY DEFINER` with `SET search_path = ''` to prevent search path hijacking.

1. **`current_app_role() -> text`**:
   Extracts `role` from `public.profiles` for `auth.uid()`. Returns `'student'` if not found.
2. **`can_view_profile(target uuid) -> boolean`**:
   Returns true if the caller is an admin, the profile owner, or a teacher/class teacher of the same classroom cohort.
3. **`is_class_teacher_of(cid uuid) -> boolean`**:
   Checks if `auth.uid()` has an assignment record in `class_teacher_assignments` for classroom `cid`.
4. **`is_subject_teacher_of(cid uuid, sid uuid) -> boolean`**:
   Checks if `auth.uid()` is assigned to teach subject `sid` in classroom `cid`.
5. **`is_student_enrolled(cid uuid, sid uuid) -> boolean`**:
   Verifies whether student `sid` is enrolled in classroom `cid`.
6. **`request_classroom_join(code text) -> jsonb`**:
   Validates `code` against `public.classrooms.join_code`. If valid, inserts a pending record into `public.join_requests` for `auth.uid()`. Returns status payload.
7. **`respond_to_join_request(req_id uuid, new_status text) -> jsonb`**:
   Verifies that `auth.uid()` is the Class Teacher for that classroom. Updates request status to `'approved'` or `'rejected'`. If approved, inserts into `student_enrollments`.

---

## 6. Migration History

1. **`001_initial_schema.sql`**:
   - Initial core tables, unique constraints, RLS policies, trigger `handle_new_auth_user()`, trigger `protect_profile_role()`, and join RPC functions.
2. **`002_add_department_to_profiles.sql`**:
   - Adds `department text` column to `public.profiles`.
   - Modifies `handle_new_auth_user()` to persist department from `auth.users.raw_user_meta_data`.
3. **`003_fix_classrooms_and_profile_permissions.sql`**:
   - Fixes PostgREST permission denied errors by granting `USAGE` on schema `public`.
   - Recreates `classrooms_public` view with `security_invoker = false`.
   - Explicitly grants `SELECT, UPDATE` on `public.profiles` and `EXECUTE` on helper functions to `authenticated`.
4. **`004_update_student_profile_fields.sql`**:
   - Adds `usn`, `phone`, `college`, `department`, `semester`, and `section` columns to `public.profiles` without hardcoded institutional defaults (`ALTER TABLE public.profiles ALTER COLUMN college DROP DEFAULT`).
   - Establishes constraints on `semester` (1-10), `phone` (7-20 chars), and `usn` (3-25 chars).
   - Creates a unique index `profiles_usn_unique_idx` on `upper(trim(usn))` to prevent USN duplication across student accounts.
   - Replaces `protect_profile_role()` with `protect_profile_fields()` to enforce zero privilege escalation:
     - Profile ID (`id`) and audit timestamp (`created_at`) cannot be modified.
     - Role (`role`) can only be modified by administrators.
     - Students can submit their USN only once when it is unassigned; once assigned, it is immutable and requires admin intervention to modify.
     - Institutional fields (`college`, `department`, `semester`, `section`) are strictly admin-controlled and rejected if modified by students.
   - Updates `handle_new_auth_user()` trigger function to initialize metadata fields while strictly hardcoding the student role and eliminating hardcoded RV College defaults.
   - Provides `public.admin_update_profile(...)` and `public.admin_update_user_role(...)` RPCs (`SECURITY DEFINER`, `search_path = ''`) restricted to administrators for managing institutional allocations and user roles.
   - Refines profile permissions: grants column-level `UPDATE (display_name, avatar_url, phone, usn, role)` to `authenticated`, where role changes are strictly guarded by `protect_profile_fields()` which throws an exception if any non-administrator attempts to alter roles.
5. **`005_student_registration_and_profile_sync.sql`**:
   - Synchronizes student registration data with `public.profiles` during signup.
   - Extends `handle_new_auth_user()` to extract student academic and contact attributes (`display_name`, `department`, `usn`, `identifier`, `phone`, `semester`, `section`, `college`) from `auth.users.raw_user_meta_data`.
   - Normalizes USN (`UPPER(TRIM(raw_usn))`) and validates against `^[0-9A-Z]{3,25}$`.
   - Eliminates concurrent signup race conditions by acquiring a transaction-level advisory lock (`pg_advisory_xact_lock`) on the normalized USN hash before checking if it already exists, with the unique index (`profiles_usn_unique_idx`) serving as the final defense.
   - Safely validates semester range (1 to 10) using bounded regex `^(?:[1-9]|10)$` prior to integer casting, eliminating integer overflow vulnerabilities.
   - Pre-validates contact phone length against Migration 004's check constraint (7 to 20 characters).
   - Guarantees zero client-side privilege escalation: strictly hardcodes `role = 'student'` regardless of input metadata.
   - Clarifies the architectural lifecycle between self-reported initial registration metadata (establishing baseline records) and subsequent administrative control (strictly enforced by Migration 004's `protect_profile_fields` trigger).
   - Uses `ON CONFLICT (id) DO NOTHING` to preserve existing profile records against post-signup tampering or replay attacks.
   - Preserves all security protections, unique index constraints, and permissions established in Migration 004 without redundant permission grants.
6. **`006_create_audit_logs.sql` (Hardened)**:
   - Creates the `public.audit_logs` table for tracking institutional administrative operations.
   - Adds indexes on `created_at DESC` and `performed_by` for performant chronological audit queries.
   - Enables Row-Level Security (RLS) with admin-only SELECT (`audit_logs_select_admin`).
   - Removes direct authenticated `INSERT` access to `public.audit_logs`: revokes `ALL` privileges from `PUBLIC`, `anon`, and `authenticated`, granting only `SELECT` to `authenticated`.
   - Provides `public.log_audit_event(action, target_resource, details, status)` (`SECURITY DEFINER`, `search_path = ''`), which strictly requires administrator authorization (`current_app_role() = 'admin'`), validates actions against an explicit whitelist of authorized event types, and derives performer ID (`auth.uid()`) and name from `public.profiles`. Non-administrators cannot call this RPC, and arbitrary event creation is prohibited.
   - Establishes automated trusted database triggers for genuine system state changes:
     - `trg_audit_profile_role_change`: Automatically logs role escalations or changes on `public.profiles`.
     - `trg_audit_class_teacher_assignment`: Automatically logs faculty mentor assignments and deletions on `public.class_teacher_assignments`.
     - `trg_audit_join_request_decision`: Automatically logs approvals and rejections on `public.join_requests`.
     - Unauthenticated/console/migration operations (`auth.uid() IS NULL`) are recorded as `'System'` (`performer_role = 'system'`), accurately preserving accountability without false attribution.
   - Guarantees tamper-proof append-only integrity with zero client-side privilege escalation.
7. **`007_class_teacher_permissions_and_scope.sql` (Hardened)**:
   - **Column Verification**: Verifies genuine columns across all scoped tables (`attendance_records`, `ia_marks`, `assignment_marks`, `subject_teacher_assignments`, and `student_enrollments`). Confirms that `attendance_sessions` does not exist in the Academio schema (attendance is recorded directly in `public.attendance_records`).
   - **Strict Profile Visibility Scope**: Updates `public.can_view_profile(p_profile_id uuid)` (`SECURITY DEFINER`, `search_path = ''`) to allow Class Teachers to view profiles of students enrolled or requesting to join their assigned classroom sections. Restricts faculty profile visibility strictly to callers with authenticated faculty or admin roles (`current_app_role() IN ('admin', 'class_teacher', 'subject_teacher')`). Students cannot discover or view faculty profiles or other student profiles through this helper.
   - **Role-Enforced Student Enrollments**: Hardens `public.student_enrollments` RLS policies (`enrollments_class_teacher_manage` and `enrollments_admin_all`). Scopes Class Teachers to their assigned classrooms and enforces via `WITH CHECK` that enrolled targets MUST have `role = 'student'`. Non-students can never be enrolled.
   - **Role-Enforced Subject Teacher Allotments**: Hardens `public.subject_teacher_assignments` RLS policies (`subject_teacher_assignments_class_teacher_modify` and `subject_teacher_assignments_admin_all`). Scopes Class Teachers to allot/manage course instructors within their assigned classrooms and enforces via `WITH CHECK` that assigned instructors MUST have `role = 'subject_teacher'`.
   - **Read-Only Academic Monitoring**: Grants Class Teachers scoped `SELECT` access to `public.attendance_records`, `public.ia_marks`, and `public.assignment_marks` for their assigned classrooms (`is_class_teacher_of(classroom_id)`), preserving subject teacher write authority and student read isolation.
   - **Grants & Privilege Preservation**: Grants necessary table-level permissions to `authenticated`, while strictly enforcing authorization via RLS. Fully preserves all existing policies and functions from Migrations 001–006.
   - *Note on Announcements*: The database schema currently lacks a dedicated `announcements` table; announcement features operate as an ephemeral application layer feature until a future database migration establishes persistent storage.
8. **`008_student_correction_requests.sql`**:
   - **Academic Correction Requests & Dispute Tracking Table**: Creates `public.correction_requests` storing student correction claims for attendance, internal assessment (CIE) test marks, and coursework assignments.
   - **Referential Integrity & Constraints**:
     - Foreign keys to `public.classrooms`, `public.subjects`, and `public.profiles` (`student_id` and `reviewed_by`).
     - Check constraint restricting `request_type` to `('attendance', 'ia_marks', 'assignment_marks')`.
     - Check constraint restricting `status` to `('pending', 'approved', 'rejected')`.
   - **Performance Indexes**:
     - `idx_correction_requests_student` on `(student_id, created_at DESC)`.
     - `idx_correction_requests_classroom_subject` on `(classroom_id, subject_id, status)`.
     - `idx_correction_requests_classroom` on `(classroom_id)`.
   - **Row-Level Security (RLS)**:
     - Enabled on `public.correction_requests`.
     - Students can view only their own requests (`student_id = auth.uid()`).
     - Subject Teachers can view requests only for courses and classrooms assigned to them (`is_subject_teacher_of(classroom_id, subject_id)`).
     - Class Teachers can view requests across all subjects for their assigned classrooms (`is_class_teacher_of(classroom_id)`).
     - Administrators have global read/write visibility.
     - Enrolled student read policy on `public.subject_teacher_assignments` so students can view subjects offered in their classroom.
     - Student INSERT policy requires:
       1. App role must be `'student'`.
       2. Student must be inserting for themselves (`student_id = auth.uid()`).
       3. Student must be enrolled in the target classroom.
       4. The subject must belong to the selected classroom (`EXISTS` check in `subject_teacher_assignments`).
       5. Initial status is forced to `'pending'` and reviewer fields must be `NULL`.
     - Direct client-side `UPDATE` and `DELETE` are disallowed for students and teachers.
   - **Atomic Adjudication RPC**:
     - `public.respond_to_correction_request(p_request_id uuid, p_decision text, p_note text)` (`SECURITY DEFINER`, `SET search_path = ''`).
     - Requires authentication.
     - Strictly enforces that caller is the assigned Subject Teacher of that classroom & subject (or Admin).
     - Mandates a non-empty faculty resolution note.
     - Prevents processing already resolved requests (`FOR UPDATE` concurrency lock).
     - Safeguard: Records decision only; does not mutate attendance or marks ledgers.
     - Execution revoked from `PUBLIC` and granted to `authenticated`.

