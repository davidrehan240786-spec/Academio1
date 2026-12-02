# Academio — Development Roadmap & Implementation Plan

## 1. Project Phasing & Milestone Overview

Academio follows a structured, milestone-driven development trajectory transitioning from a standalone mock prototype to a fully persistent, cloud-native academic intelligence SaaS:

```mermaid
flowchart LR
    P1["Phase 1: Foundation & Prototype"] --> P2["Phase 2: Core Schema & Auth"]
    P2 --> P21["Phase 2.1: Announcements & Circulars"]
    P21 --> P22["Phase 2.2: Alerts & Notifications"]
    P22 --> P23["Phase 2.3: Assignments & Submissions"]
    P23 --> P3["Phase 3: Automated Attendance Intelligence"]
    P3 --> P4["Phase 4: Multi-Tenant & Mobile Scale"]
    P4 --> P5["Phase 5: Production Readiness & Deployment"]
    P5 --> P6["Phase 6: Complete College Management Workflows"]
```

---

## 2. Phase Breakdown & Detailed Task Tracker

### Phase 1: Foundation & User Experience Prototype
*Status: COMPLETED (100%)*
- [x] Design role-tailored dashboards for Administrator, Class Teacher, Subject Teacher, and Student.
- [x] Implement VTU academic calculation logic (attendance percentage, safe/warning/critical thresholds).
- [x] Create deterministic offline mock dataset (`src/data/mockData.ts`) covering colleges, departments, classrooms, faculty, students, marks, and attendance.
- [x] Integrate interactive SVG animated character login interface with pupil tracking and password peek animations.
- [x] Establish responsive navigation shell with role switching, toast system, and search capabilities.

### Phase 2: Supabase Core Schema & Data Layer
*Status: COMPLETED (100% Implemented)*
- [x] Author `001_initial_schema.sql` defining 10 core tables: `profiles`, `classrooms`, `subjects`, `class_teacher_assignments`, `subject_teacher_assignments`, `student_enrollments`, `join_requests`, `attendance_records`, `ia_marks`, `assignment_marks`.
- [x] Stored procedures for secret join code verification (`request_classroom_join`) and coordinator response (`respond_to_join_request`).
- [x] Author `002_add_department_to_profiles.sql` adding `department` column to `public.profiles`.
- [x] Author `003_fix_classrooms_and_profile_permissions.sql` creating `classrooms_public` with `security_invoker = false`.
- [x] Author `004_update_student_profile_fields.sql` adding `usn`, `phone`, `college`, `semester`, `section`, with validation and `protect_profile_fields()`.
- [x] Author `005_student_registration_and_profile_sync.sql` hardening public registration and metadata synchronization.
- [x] Author `006_create_audit_logs.sql` adding `public.audit_logs` and automated triggers for role changes, teacher assignments, and join decisions.
- [x] Author `007_class_teacher_permissions_and_scope.sql` providing scoped student access for class teachers.
- [x] Author `008_student_correction_requests.sql` creating `public.correction_requests` and review procedures.
- [x] Author `009_admin_system_and_config.sql` introducing `public.academic_config` and administrative controls.
- [x] Author `010_coordinator_student_profile_update.sql` allowing Class Teachers and Admins to safely update student contact information.

### Phase 2.1: Announcements & Circulars
*Status: COMPLETED (100% Implemented)*
- [x] Author `011_announcements_and_circulars.sql` creating `public.announcements` table with role targeting (`all`, `students`, `teachers`, `class_teachers`), category, priority, and classroom/subject/college boundaries.
- [x] Implement secure RLS policies for Admin, Class Teacher, Subject Teacher, and Student roles with tenant boundary verification.
- [x] Build data access APIs in `src/lib/supabase/api.ts` (`listAnnouncements`, `insertAnnouncement`, `deleteAnnouncement`).
- [x] Connect `AnnouncementsView` UI to live Supabase backend with loading, empty, and error states.

### Phase 2.2: Persistent Alerts & In-App Notifications
*Status: COMPLETED (100% Implemented)*
- [x] Author `012_notifications.sql` creating `public.notifications` table with type classification, severity, classroom/subject linkage, and read status tracking (`read_at`, `is_read`).
- [x] Implement fail-closed RLS policies ensuring students access strictly their own notifications, and teachers access only notifications within their assigned classroom/subject and college boundaries.
- [x] Build data access APIs in `src/lib/supabase/api.ts` (`listNotifications`, `markNotificationAsRead`, `markAllNotificationsAsRead`, `insertNotification`, `deleteNotification`).
- [x] Connect notification drawer in `AppLayout.tsx` with live unread badge count, mark-read, and dismissal.

### Phase 2.3: Persistent Assignments & Assignment Management
*Status: COMPLETED (100% Implemented)*
- [x] Author `013_assignments.sql` creating `public.assignments` and `public.assignment_submissions` tables with timestamps, late calculation, and max marks constraints.
- [x] Implement Security Definer triggers for assignment authoring and student enrollment verification.
- [x] Configure private Supabase Storage bucket (`assignments`) with role-based storage policies:
  - `attachments/{assignment_id}/...`: Uploaded by teachers/admins; readable by enrolled students.
  - `submissions/{assignment_id}/{student_id}/...`: Uploaded by students for their own submissions; readable by assigned teachers and admins.
- [x] Build data access APIs in `src/lib/supabase/api.ts` (`listPersistentAssignments`, `insertPersistentAssignment`, `updatePersistentAssignment`, `deletePersistentAssignment`, `listAssignmentSubmissions`, `submitStudentAssignment`, `gradeAssignmentSubmission`, `uploadAssignmentAttachment`, `uploadSubmissionFile`, `getAssignmentFileUrl`).
- [x] Connect `StudentViews`, `ClassTeacherViews`, and `TeacherViews` with live assignment listing, solution uploads, grading, attachment downloads, and loading/empty/error states.

### Phase 3: Automated Attendance Intelligence & VTU Report Generation
*Status: COMPLETED (100% Implemented)*
- [x] Author `014_automated_intelligence_and_reports.sql` creating automated notification triggers for low attendance (<75% warning, <65% critical) and IA performance decline (IA-2 < IA-1 by >15%).
- [x] Build client-side reactive Attendance Intelligence Engine (`src/lib/intelligence.ts`) with idempotent deduplication.
- [x] Build VTU Form A attendance condonation registers generator with PDF and Excel export support.
- [x] Provide classroom-level shortage analytics and IA decline insights for faculty dashboards.

### Phase 4: Multi-Tenant Scale & Mobile PWA
*Status: COMPLETED (100% Implemented)*
- [x] Author `015_multi_tenant_isolation.sql` establishing strict institutional boundary checks across all queries, views, and mutation RPCs.
- [x] Implement Progressive Web App (PWA) manifest (`manifest.webmanifest`), icons, and service worker (`sw.js`) with cache bypass for sensitive endpoints (`/auth/v1/`).
- [x] Create responsive mobile UI optimizations with install prompt banner (`PWAInstallBanner.tsx`).
- [x] Build comprehensive Playwright end-to-end browser test suite (`e2e/*.spec.ts`) covering authentication, role navigation, attendance, assignments, and notifications.
- [x] Configure GitHub Actions CI pipeline (`.github/workflows/ci.yml`).

### Phase 5: Production Readiness & Deployment Preparation
*Status: COMPLETED (100% Implemented)*
- [x] Author `016_institutional_profile_and_production_config.sql` adding institutional identity columns and secure administrative configuration RPC.
- [x] Implement production environment validation and diagnostics (`validateProductionConfig`) with live health check widget in Admin settings.
- [x] Complete production deployment configs for Vercel (`vercel.json`), Netlify (`netlify.toml`), and static SPA hosts (`public/_redirects`).
- [x] Author comprehensive production deployment runbook (`DEPLOYMENT.md`) covering migrations 001–016, Edge Function setup, private storage, custom SMTP, disaster recovery, and offline PWA protocols.

### Phase 6: Complete College Management Workflows
*Status: COMPLETED (100% Implemented)*
- [x] Author `017_college_management_workflows.sql`:
  - Guardian contact columns on `public.profiles` (`guardian_name`, `guardian_phone`, `guardian_email`, `guardian_relation`, `preferred_contact_method`, `guardian_alert_threshold`).
  - Classroom weekly timetable table `public.timetables` with multi-tenant RLS and unique day/period index.
  - Classroom transfer RPC `transfer_student_classroom`.
  - Batch cohort semester promotion RPC `admin_promote_classroom_students`.
  - Discrepancy adjudication RPC with automatic ledger sync `respond_and_apply_correction_request`.
- [x] Bulk CSV/Excel student & faculty import with client-side parsing, error reporting, and one-click database provisioning.
- [x] Faculty weekly lecture workload matrix & allocation calculations with printable schedule.
- [x] Semester cohort promotion and academic year rollover wizards in Administrator console.
- [x] Weekly classroom timetable scheduler & calendar viewer across Admin, Class Teacher, Teacher, and Student roles.
- [x] Attendance correction approval workflow with automatic attendance ledger synchronization.
- [x] Internal Assessment (CIE) class performance analytics (Average, Pass Rate, Highest, Lowest, Distinction/First Class breakdown).
- [x] Official printable Student Term Academic Report Card generator in VTU format (`printStudentReportCardPDF`).

---

## 3. Next Planned Phases (Future Roadmap Ahead)

### Phase 7: External Integrations & Advanced Governance
*Status: PLANNED*
- [ ] WhatsApp & SMS Gateway live carrier integration for critical attendance shortage parent dispatches.
- [ ] Direct VTU University Examination Portal API integration for automated IA score synchronization.
- [ ] Fine-grained institutional sub-role hierarchies (HOD, Dean of Academics, Controller of Examinations).
- [ ] AI-assisted student study plan recommendation engine based on continuous evaluation performance.

---

## 4. Deployment Status: Code vs Cloud

| Component | Codebase Status | Cloud Deployment Status |
| :--- | :--- | :--- |
| Migrations 001–003 | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor if fresh |
| Migrations 004–010 | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor if fresh |
| Migration 011 (Announcements) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor |
| Migration 012 (Notifications) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor |
| Migration 013 (Assignments & Storage) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor & Storage setup |
| Migration 014 (Intelligence & Reports) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor |
| Migration 015 (Multi-Tenant Isolation) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor |
| Migration 016 (Institutional Profile & Config) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor |
| Migration 017 (College Management Workflows) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor |
| Migration 018 (Assignments Grants & Admin Provisioning Fix) | ✅ Complete | ⚠️ Requires execution in Supabase SQL Editor |
| Edge Function (`admin-provision-user`) | ✅ Complete in `supabase/functions/` (Self-Healing Admin Lookup) | ⚠️ Requires `supabase functions deploy` |
| Hosting Configurations (`vercel.json`, `netlify.toml`) | ✅ Complete | 🚀 Ready for zero-config Git push deployment |
| Pre-Demonstration E2E Workflow & UI Pass | ✅ Complete (509/509 Tests Passed) | 🚀 Zero TypeScript errors, zero dead links, bundle verified |
