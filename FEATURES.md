# Academio — Features Specification & Implementation Matrix

## 1. Feature Status Overview

This document provides a granular, truthful breakdown of all features in Academio, distinguishing between **Fully Implemented**, **Partially Implemented**, **Planned**, and **Known Issues**.

```
┌─────────────────────────────────────────────────────────────┐
│                     ACADEMIO FEATURE MATURITY               │
│                                                             │
│  [██████████████████████░░░░░░░░░░░░] 65% Full Feature Spec │
│                                                             │
│  • Implemented: Core UI, 4 Role Dashboards, Core DB Schema  │
│  • Partially Implemented: Mock-backed Alerts, Corrections   │
│  • In-Verification: Supabase Cloud Email Verification       │
│  • Planned: Extended DB tables, Automated notifications     │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Granular Feature Matrix

| Feature | Category | Target Roles | UI Status | Supabase Status | Current State & Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Animated SVG Login Screen** | Auth | All Roles | ✅ Complete | ✅ Connected | Eye-tracking coordinates, password peek gesture, error animations. |
| **Public Student Registration** | Auth | Student | ✅ Complete | ✅ Connected | Strictly enforces `student` role; captures display name & department. |
| **Dedicated Email Verification UI** | Auth | Student | ✅ Complete | ⚠️ Verification Pending | Dedicated screen with instructions, 60s cooldown resend timer, PKCE exchange. |
| **Admin Privilege Promotion** | Auth | Admin | ⚠️ DB Only | ✅ Complete | Must be performed via Supabase SQL Editor (`UPDATE profiles SET role = 'admin'`). |
| **Offline Sandbox Demo Mode** | Core | All Roles | ✅ Complete | N/A (In-Memory) | Automatic fallback when env vars are absent; supports one-click role switching. |
| **Global Shell & Navigation** | Navigation | All Roles | ✅ Complete | ✅ Connected | Dynamic role badge, global academic search, notification drawer, toast stack. |
| **Classroom Join via Secret Code** | Enrollment | Student | ✅ Complete | ✅ Connected | Student submits join code via `request_classroom_join` RPC. Code is never exposed. |
| **Class Teacher Join Approval** | Enrollment | Class Teacher | ✅ Complete | ✅ Connected | Coordinator inspects pending queue and executes `respond_to_join_request` RPC. |
| **Period Attendance Ledger** | Attendance | Subject Teacher | ✅ Complete | ✅ Connected | Daily attendance entry with batch toggle (`P`/`A`), upserts into `attendance_records`. |
| **Student Attendance Visualizer** | Attendance | Student | ✅ Complete | ✅ Connected | Real-time calculation of percentage, safe/warning/critical status (VTU 75%/85%). |
| **CIE / IA Marks Entry** | Assessment | Subject Teacher | ✅ Complete | ✅ Connected | Score recording per test (`IA-1`, `IA-2`, `Lab Test`) with max marks ceiling validation. |
| **CIE / IA Student Scorecard** | Assessment | Student | ✅ Complete | ✅ Connected | Displays personal test scores, class average comparisons, and calculated grades. |
| **Coursework Assignment Portal** | Coursework | Teacher/Student | ✅ Complete | 🟡 Partial | UI supports assignment creation & grading; currently backed by `AppContext` mock state. |
| **Academic Shortage Alerts** | Intelligence | All Roles | ✅ Complete | 🟡 Partial | Rule engine evaluates attendance & IA trends; alerts stored in `AppContext` mock state. |
| **Discrepancy Correction Requests** | Transparency | Class Teacher/Student | ✅ Complete | 🟡 Partial | Students submit dispute forms; Class Teachers approve/reject in `AppContext` mock state. |
| **College & Department Management** | Admin | Admin | ✅ Complete | 🟡 Partial | Admin configures institutional parameters; backed by `AppContext` mock state. |
| **Administrative Audit Trail** | Governance | Admin | ✅ Complete | 🟡 Partial | UI renders administrative action timeline; backed by `AppContext` mock state. |
| **Avatar Profile Picture Upload** | User Profile | All Roles | ❌ Planned | ❌ Planned | Requires Supabase Storage bucket configuration (`avatars`). |
| **Automated Guardian SMS/Email** | Alerts | Admin/Teacher | ❌ Planned | ❌ Planned | Requires webhook/Edge function integration with Twilio/Resend. |
| **VTU Form A Attendance PDF Export** | Reporting | Admin/Teacher | ❌ Planned | ❌ Planned | Requires client-side PDF generation engine (jsPDF). |

---

## 3. Deep Dive: Implemented vs Mock Data Boundaries

To ensure complete architectural clarity, the following table maps which domain entities persist to PostgreSQL vs which live in React `AppContext` memory:

### 3.1 Entities Persisted in PostgreSQL (`supabase/migrations/`)
- **`profiles`**: User identity, display name, department, authoritative role, creation timestamp.
- **`classrooms`**: Sections, semester, academic year, status, private `join_code`.
- **`classrooms_public`**: Sanitized public view of active classrooms.
- **`subjects`**: Course catalog, course codes, course names.
- **`class_teacher_assignments`**: Mappings between Class Teachers and classroom sections.
- **`subject_teacher_assignments`**: Mappings between Subject Teachers, courses, and sections.
- **`student_enrollments`**: Active roster of students confirmed in classroom sections.
- **`join_requests`**: Audit trail of pending, approved, and rejected enrollment requests.
- **`attendance_records`**: Granular student attendance records by date, subject, and section.
- **`ia_marks`**: Internal assessment scores per test milestone.
- **`assignment_marks`**: Continuous evaluation scores per assignment.

### 3.2 Entities Currently Maintained in `AppContext` Mock Memory
- **`colleges`**: Institutional hierarchy, affiliation, establishment year.
- **`departments`**: Department codes, HOD names, aggregate faculty/student counts.
- **`academicConfig`**: VTU threshold percentages (75% minimum, 85% safe), evaluation frequency.
- **`academicAlerts`**: Shortage warning records generated in-memory.
- **`correctionRequests`**: Discrepancy claims submitted by students.
- **`announcements`**: College-wide circulars and exam notifications.
- **`auditLogs`**: Administrative event history log.
- **`subjectAssessmentConfigs`**: Subject grading weights and lock states.

*Note: Migration `004` (outlined in [PLAN.md](./PLAN.md)) will migrate these remaining collections into dedicated PostgreSQL tables.*

---

## 4. Known Bugs & Active Unresolved Issues

### 4.1 Supabase Cloud Password Login HTTP 400 (`email_not_confirmed`)
- **Symptoms**: After registering a new account, logging in with valid email/password returns HTTP 400 Bad Request.
- **Root Cause**: The Supabase Cloud project has **Confirm email** enabled by default. GoTrue blocks password login until the email confirmation link is clicked.
- **Resolution Path**:
  - The UI now routes the user to the dedicated **Verify Email** screen.
  - User must verify via email link, OR administrator must toggle "Confirm email" off in Supabase Auth settings, OR configure custom SMTP for reliable delivery.
- **Current Status**: Documented in [AUTH.md](./AUTH.md) and [DEBUGGING.md](./DEBUGGING.md).

### 4.2 Refresh Data Prior to Active Session
- **Previous Symptom**: Console displayed 401 Unauthorized errors on `profiles` and `classrooms_public` on initial page load.
- **Resolution**: `AppContext.tsx` was updated to guard all data hydration calls behind an active `session` check, and Migration `003` ensured `classrooms_public` is readable by `anon` and `authenticated`.
- **Current Status**: RESOLVED.

