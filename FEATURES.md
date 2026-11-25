# Academio — Features Specification & Implementation Matrix

## 1. Feature Status Overview

This document provides a granular, truthful breakdown of all features in Academio, distinguishing between **Fully Implemented in Codebase**, **Pending Manual Cloud Execution**, and **Planned**.

```
┌─────────────────────────────────────────────────────────────┐
│                     ACADEMIO FEATURE MATURITY               │
│                                                             │
│  [████████████████████████████████████] 100% Implemented    │
│                                                             │
│  • Implemented: Core UI, 4 Role Dashboards, DB Schema (001- │
│    016), Announcements, Notifications, Assignments, Storage,│
│    Intelligence Engine, VTU Form A Reports, Multi-Tenant    │
│    Isolation, Mobile PWA, Playwright E2E Suite, Production  │
│    Diagnostics & Institutional Configuration                │
│  • Production Ready: Hosting configs (Vercel, Netlify) and  │
│    complete deployment runbooks authored                    │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Granular Feature Matrix

| Feature | Category | Target Roles | UI Status | Supabase Status | Implementation State & Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Animated SVG Login Screen** | Auth | All Roles | ✅ Complete | ✅ Connected | Eye-tracking coordinates, password peek gesture, error animations. |
| **Public Student Registration** | Auth | Student | ✅ Complete | ✅ Connected | Strictly enforces `student` role; captures display name & department. Hardened in Migration 005. |
| **Dedicated Email Verification UI** | Auth | Student | ✅ Complete | ✅ Connected | Dedicated screen with instructions, 60s cooldown resend timer, PKCE exchange. |
| **Admin Provisioning & Role Management** | Auth/Admin | Admin | ✅ Complete | ✅ Connected | Invokes secure `admin-provision-user` Edge Function. Admin update profile RPCs. |
| **Offline Sandbox Demo Mode** | Core | All Roles | ✅ Complete | N/A (In-Memory) | Automatic fallback when env vars are absent; supports one-click role switching. |
| **Global Shell & Navigation** | Navigation | All Roles | ✅ Complete | ✅ Connected | Dynamic role badge, global academic search, notification drawer, toast stack. |
| **Classroom Join via Secret Code** | Enrollment | Student | ✅ Complete | ✅ Connected | Student submits join code via `request_classroom_join` RPC. Code is never exposed. |
| **Class Teacher Join Approval** | Enrollment | Class Teacher | ✅ Complete | ✅ Connected | Coordinator reviews pending queue and executes `respond_to_join_request` RPC. |
| **Period Attendance Ledger** | Attendance | Subject Teacher | ✅ Complete | ✅ Connected | Daily attendance entry with batch toggle (`P`/`A`), upserts into `attendance_records`. |
| **Student Attendance Visualizer** | Attendance | Student | ✅ Complete | ✅ Connected | Real-time calculation of percentage, safe/warning/critical status (VTU 75%/85%). |
| **CIE / IA Marks Entry** | Assessment | Subject Teacher | ✅ Complete | ✅ Connected | Score recording per test (`IA-1`, `IA-2`, `Lab Test`) with max marks ceiling validation. |
| **CIE / IA Student Scorecard** | Assessment | Student | ✅ Complete | ✅ Connected | Displays personal test scores, class average comparisons, and calculated grades. |
| **Discrepancy Correction Requests** | Transparency | Class Teacher/Student | ✅ Complete | ✅ Connected | Students submit dispute forms; Class Teachers approve/reject via Migration 008 RPCs. |
| **Administrative Audit Trail** | Governance | Admin | ✅ Complete | ✅ Connected | Implemented in Migration 006 with automated triggers for key mutating actions. |
| **Institutional Academic Config** | Governance | Admin | ✅ Complete | ✅ Connected | Implemented in Migration 009 with VTU thresholds and locking rules. |
| **Announcements & Circulars (Phase 2.1)** | Communication | All Roles | ✅ Complete | ✅ Connected | Migration 011 with role targeting (`all`, `students`, `teachers`, `class_teachers`), priority, and college boundary checks. |
| **Persistent Alerts & Notifications (Phase 2.2)** | Notifications | All Roles | ✅ Complete | ✅ Connected | Migration 012 with student isolation, read-status tracking (`is_read`, `read_at`), and unread indicator badge. |
| **Persistent Assignments & Submissions (Phase 2.3)**| Coursework | All Roles | ✅ Complete | ✅ Connected | Migration 013 with due dates, late detection, max marks, student submission uploads, and grading. |
| **Supabase Storage Integration (Phase 2.3)** | Storage | Teacher/Student | ✅ Complete | ✅ Connected | Private `assignments` bucket with signed URL retrieval for teacher attachments and student submissions. |
| **Automated Attendance Alerts Engine (Phase 3)** | Intelligence | All Roles | ✅ Complete | ✅ Connected | Migration 014 triggers + reactive client intelligence (`src/lib/intelligence.ts`) with idempotent deduplication (<75%, <65%). |
| **IA Performance Decline Alerts (Phase 3)** | Intelligence | Teacher/Student | ✅ Complete | ✅ Connected | Migration 014 triggers evaluating IA-2 vs IA-1 performance drops (>15%). |
| **VTU Form A Condonation Registers (Phase 3)** | Reporting | Admin/Teacher | ✅ Complete | ✅ Connected | VTU Form A attendance registers generator with PDF and Excel export support. |
| **Multi-Tenant College Isolation (Phase 4)** | Security | All Roles | ✅ Complete | ✅ Connected | Migration 015 enforcing strict tenant isolation across classrooms, subjects, profiles, and RPCs. |
| **Progressive Web App & Offline Caching (Phase 4)** | Mobile/Offline | All Roles | ✅ Complete | ✅ Connected | `manifest.webmanifest`, versioned `sw.js` with auth exclusions, `PWAInstallBanner.tsx`. |
| **Playwright Automated E2E Test Suite (Phase 4)** | Quality | Dev/CI | ✅ Complete | ✅ Connected | 6 test specifications (`e2e/*.spec.ts`) integrated into GitHub Actions CI pipeline. |
| **Institutional Profile & Identity (Phase 5)** | Governance | Admin | ✅ Complete | ✅ Connected | Migration 016 with college identity fields (`college_name`, `college_code`, `affiliation`, `departments`) and update RPC. |
| **Production Diagnostics & System Health (Phase 5)** | Reliability | Admin | ✅ Complete | ✅ Connected | `validateProductionConfig()` utility with live Admin diagnostic cards. |
| **Production Hosting Readiness (Phase 5)** | DevOps | All Roles | ✅ Complete | ✅ Connected | `vercel.json`, `netlify.toml`, `public/_redirects`, and comprehensive `DEPLOYMENT.md`. |

---

## 3. Deep Dive: Database Persistence vs In-Memory Mock State

### 3.1 Entities Persisted in PostgreSQL (`supabase/migrations/`)
- **`profiles`**: User identity, display name, department, USN, phone, college, semester, section, status, role (`001`, `002`, `004`, `005`, `009`, `010`).
- **`classrooms`**: Sections, semester, academic year, status, private `join_code` (`001`, `003`).
- **`classrooms_public`**: Sanitized public view of active classrooms without secret join codes.
- **`subjects`**: Course catalog, course codes, course names (`001`).
- **`class_teacher_assignments`**: Mappings between Class Teachers and classroom sections (`001`, `007`).
- **`subject_teacher_assignments`**: Mappings between Subject Teachers, courses, and sections (`001`).
- **`student_enrollments`**: Active roster of students confirmed in classroom sections (`001`).
- **`join_requests`**: Audit trail of pending, approved, and rejected enrollment requests (`001`).
- **`attendance_records`**: Granular student attendance records by date, subject, and section (`001`).
- **`ia_marks`**: Internal assessment scores per test milestone (`001`).
- **`assignment_marks`**: Continuous evaluation scores per assignment (`001`).
- **`audit_logs`**: Administrative and operational event history log (`006`).
- **`correction_requests`**: Discrepancy claims submitted by students and resolution notes (`008`).
- **`academic_config`**: Institutional VTU parameters, attendance thresholds, lock states, college identity (`college_name`, `college_code`, `affiliation`, `departments`), and contact info (`009`, `016`).
- **`announcements`**: Targeted circulars, exam notices, and priority announcements (`011`).
- **`notifications`**: Persistent academic alerts, shortage warnings, and system notifications (`012`, `014`).
- **`assignments`**: Coursework tasks, instructions, due dates, max marks, attachment paths (`013`).
- **`assignment_submissions`**: Student solution files, late submission status, grades, feedback (`013`).
- **Supabase Storage (`assignments` bucket)**: Attachments and student submission file storage with RLS policies (`013`).
- **Automated Intelligence Triggers**: Automated attendance shortage (<75%, <65%) and IA decline evaluation functions (`014`).
- **Multi-Tenant Boundaries**: Institutional isolation functions (`current_user_college`, `is_authorized_for_college`) and table policies (`015`).

### 3.2 Entities Fallback in Offline Demo Mode
When `isSupabaseConfigured === false`:
- All aforementioned entities fall back to realistic in-memory seed collections in `src/data/mockData.ts` and `AppContext.tsx`.
- Demonstrators can toggle roles, simulate submissions, add marks, and test without a database.

---

## 4. Operational Boundaries & Security Highlights

1. **Zero Client-Side Privilege Escalation**:
   - Client signup never accepts or passes role parameters; database trigger hardcodes `'student'`.
   - Admin and coordinator updates strictly use `SECURITY DEFINER` stored procedures.
2. **Fail-Closed College Boundaries**:
   - Announcements, notifications, and assignments strictly validate caller and recipient institutional college affiliations.
3. **Storage Security**:
   - `assignments` bucket is strictly private; students cannot read peer submissions; download links use short-lived signed URLs.
