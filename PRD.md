# Academio — Product Requirements Document (PRD)

## 1. Executive Summary & Vision

**Academio** is an academic management and student intelligence portal built for engineering colleges affiliated with state technological universities (specifically tailored to Visvesvaraya Technological University - VTU guidelines). 

The platform bridges institutional administrative workflows and real-time student academic tracking by unifying four core pillars:
1. **Attendance Auditing & Shortage Early Warning Systems** (VTU 75% / 85% rule compliance).
2. **Continuous Internal Evaluation (CIE / IA) Tracking** (test marks, assignment evaluations, lab assessments).
3. **Classroom Coordination & Enrollment Governance** (invite codes, teacher approvals, role-gated section rosters).
4. **Correction Requests & Multi-Role Transparency** (enabling students to challenge data discrepancies with auditable approval chains).

Academio operates in a **hybrid operational architecture**:
- **Live Cloud Mode**: Powered by Supabase (PostgreSQL 15+, Supabase Auth with PKCE, Row-Level Security, database triggers, and RPC security functions).
- **Offline / Sandbox Demo Mode**: When cloud credentials are not supplied, the platform falls back to an in-memory, deterministic mock dataset allowing instant demonstration and isolated testing without network access.

---

## 2. Target Personas & Core Workflows

### 2.1 Institutional Administrator (`admin`)
- **Role Profile**: Dean of Academics, Principal, or Academic Registrar.
- **Objectives**: Complete oversight over institution departments, classrooms, faculty assignments, system audit logs, and institutional academic policies.
- **Primary Workflows**:
  - Review college-wide key performance indicators (total enrollments, faculty counts, critical attendance alerts).
  - Manage user directories (promote verified faculty to Class Teacher or Subject Teacher roles; manage active/inactive statuses).
  - Inspect audit logs for administrative events, grade overrides, and permission modifications.
  - Configure institutional academic calendar thresholds (e.g., minimum attendance percentage, warning cutoff, IA evaluation frequency).

### 2.2 Class Teacher (`class_teacher`)
- **Role Profile**: Designated faculty mentor and coordinator for a specific classroom section (e.g., 5th Sem CSE - Section A).
- **Objectives**: Holistic academic health and pastoral care for a cohort of 50–70 students.
- **Primary Workflows**:
  - Review and approve/reject student join requests for their assigned classroom section.
  - Monitor aggregate attendance and IA performance across all subjects taught in that section.
  - Identify at-risk students falling below the 75% attendance threshold or showing declining IA trends.
  - Review and act upon student correction requests (attendance discrepancies, marks re-evaluation).

### 2.3 Subject Teacher (`teacher` / `subject_teacher`)
- **Role Profile**: Faculty member delivering a specific theory course, laboratory, or integrated subject.
- **Objectives**: Efficient day-to-day session tracking, periodic marks entry, and assignment grading.
- **Primary Workflows**:
  - Log daily session attendance period-by-period with batch present/absent toggling.
  - Record CIE / IA marks (IA-1, IA-2, IA-3, Lab Internals) against configured maximum marks.
  - Publish assignments with submission deadlines, evaluate submissions, and assign scores.
  - Track subject syllabus completion and student class averages.

### 2.4 Student (`student`)
- **Role Profile**: Enrolled undergraduate engineering student.
- **Objectives**: Real-time visibility into academic standings to prevent semester condonation or exam detention.
- **Primary Workflows**:
  - Self-register on the platform and verify email identity.
  - Join a classroom section by entering an official classroom join code.
  - Monitor subject-wise attendance percentages, safe cutoffs, and required attendance to reach 75%/85%.
  - Track IA marks against class averages, download assignment briefs, and submit deliverables.
  - Submit formal discrepancy correction requests to class teachers.

---

## 3. Academic & Regulatory Requirements (VTU Compliance)

Academio models academic regulations in accordance with typical VTU autonomy and standard university guidelines:

| Metric | Threshold | System Action / Severity |
| :--- | :--- | :--- |
| **Attendance ≥ 85%** | Safe Zone | Standard status, green badge, eligible for university examinations. |
| **Attendance 75% – 84.9%** | Warning Zone | Amber warning alert raised; student advised to attend upcoming sessions. |
| **Attendance 65% – 74.9%** | Critical / Condonation | Red critical alert; requires medical condonation approval or principal intervention. |
| **Attendance < 65%** | Detained / Not Eligible | Blacklist status; flagged in administrative reports; ineligible to sit for final semester exams. |
| **CIE / IA Passing Marks** | ≥ 40% (e.g. 12/30) | Underperformance warning flagged to Class Teacher and Student dashboard if below threshold. |
| **Continuous Evaluation** | 2-3 IA Tests + Assignments | Aggregation formula computes net CIE according to subject assessment scheme. |

---

## 4. Functional Requirements Matrix

### 4.1 Authentication, Registration & Session Management
- **FR-AUTH-01**: Public registration must strictly enforce account creation with the `student` role. Client requests cannot specify or elevate roles.
- **FR-AUTH-02**: Registration metadata must capture Display Name and Department selection from a standardized institutional department list.
- **FR-AUTH-03**: When Supabase requires email verification (`data.session = null`), the UI must route the user to a dedicated Email Verification screen with 60-second resend cooldown timers.
- **FR-AUTH-04**: Password authentication must authenticate exclusively via institutional email; USN is not accepted as an auth credential for Supabase Auth.
- **FR-AUTH-05**: Role assignment to privileged tiers (`admin`, `class_teacher`, `subject_teacher`) is restricted to database-level administration or authorized administrative workflows.
- **FR-AUTH-06**: In live Supabase mode, sessions must strictly derive from `supabase.auth.getSession()` and `public.profiles`. The application must never fall back to demo personas when cloud authentication is configured.

### 4.2 Classroom Management & Enrollment
- **FR-CLS-01**: Classrooms are created by administrators or class coordinators, specifying Name, Semester, Section, Academic Year, and a unique `join_code`.
- **FR-CLS-02**: The `join_code` must remain confidential and never be exposed in public views or lists.
- **FR-CLS-03**: Students join classrooms via an RPC call (`request_classroom_join(code)`) that verifies the code server-side and creates a pending join request.
- **FR-CLS-04**: Class teachers can inspect pending requests and approve or reject them via an RPC call (`respond_to_join_request(request_id, status)`).

### 4.3 Attendance Tracking
- **FR-ATT-01**: Subject teachers record attendance sessions by date, classroom, subject, and student present/absent boolean status.
- **FR-ATT-02**: Attendance records enforce unique constraints per `(classroom_id, subject_id, date_attended, student_id)`.
- **FR-ATT-03**: Aggregate attendance calculation derives total conducted classes, total attended, and percentage on demand.

### 4.4 Internal Assessment (IA) & Assignment Evaluation
- **FR-IA-01**: Teachers record IA marks by assessment type (`IA-1`, `IA-2`, `Lab Test`), validating marks against configured ceiling thresholds.
- **FR-IA-02**: Teachers record assignment marks per student.
- **FR-IA-03**: Students can inspect their scores, class averages, and percentage achievements per subject.

### 4.5 Academic Alerts & Student Intelligence
- **FR-ALT-01**: Real-time evaluation of attendance and IA performance triggers structured academic alerts (`attendance_critical`, `attendance_warning`, `ia_decline`).
- **FR-ALT-02**: Class teachers and students can filter alerts by severity (`critical`, `high`, `medium`, `low`) and status (`open`, `in_progress`, `resolved`).

### 4.6 Discrepancy & Correction Requests
- **FR-COR-01**: Students can submit formal correction requests specifying discrepancy type (Attendance or IA Marks), target subject, original value, requested correction, and detailed justification.
- **FR-COR-02**: Class teachers can review correction requests, approve or reject them, and record a resolution note.

---

## 5. Non-Functional Requirements (NFR)

1. **Security & Data Isolation**:
   - PostgreSQL Row-Level Security (RLS) is enabled on all tables.
   - Database functions use `SECURITY DEFINER` with fixed `SET search_path = ''` to prevent search path injection attacks.
   - Public schema grants strictly separate read-only views (`classrooms_public`) from privileged operational tables.
2. **Performance & Responsiveness**:
   - First Contentful Paint (FCP) < 1.2s on standard broadband.
   - Mobile-first responsiveness across standard smartphone (375px+), tablet (768px+), and desktop (1280px+) displays.
3. **Availability & Graceful Degradation**:
   - Zero-crash fallback to offline mock mode when `.env.local` lacks valid Supabase keys.
   - Explicit user-friendly alerts when network errors, auth rate limits, or permission rejections occur.
4. **Data Integrity & Immutability**:
   - Profile role modifications are protected by PostgreSQL triggers (`protect_profile_role`) preventing unauthorized changes.
   - Unique constraints prevent duplicate attendance entries for the same student on the same date and period.

---

## 6. Implementation Scope & Current Reality

| Component | Status | Reality Notes |
| :--- | :--- | :--- |
| **Role-Based Views (4 Roles)** | Implemented | Admin, Class Teacher, Subject Teacher, and Student views fully built in React. |
| **Supabase Core Schema** | Implemented | Migrations 001–010 define core tables, profile hardening, audit logs, and correction requests. |
| **Announcements & Circulars (Phase 2.1)** | Implemented | Migration 011 defines `public.announcements` with role targeting, priorities, and tenant boundaries. |
| **Persistent Alerts & Notifications (Phase 2.2)** | Implemented | Migration 012 defines `public.notifications` with student isolation and read-status tracking. |
| **Assignments & Submissions (Phase 2.3)** | Implemented | Migration 013 defines `public.assignments`, `public.assignment_submissions`, and private Supabase Storage bucket `assignments`. |
| **Student Public Signup** | Implemented | Restricts role to `student`, captures display name & department; hardened via Migration 005. |
| **Dedicated Verification Screen** | Implemented | Displays email, resend button with 60s cooldown, handles PKCE auth code exchange. |
| **Supabase Cloud Execution** | Manual Step | Migrations 001–013 and Storage bucket require manual execution/creation in the Supabase Cloud dashboard by the user. |
| **Automated Attendance Intelligence** | Planned | Background triggers / Edge Functions to automatically evaluate <75% attendance thresholds into notifications. |
| **VTU Form A PDF Generator** | Planned | Official attendance condonation export report engine. |

