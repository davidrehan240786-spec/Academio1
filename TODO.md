# TODO – Academio Implementation & Roadmap

## Phase 1 – Foundation & Schema
- [x] Initialise Supabase project structure and migration directory.
- [x] Write initial migration (`001_initial_schema.sql`) defining tables, FK relationships, UNIQUE constraints and enabling RLS.
- [x] Add department column to profiles (`002_add_department_to_profiles.sql`).
- [x] Fix public classroom view permissions (`003_fix_classrooms_and_profile_permissions.sql`).

## Phase 2 – Profile Hardening & Core Administration
- [x] Student profile fields (`usn`, `phone`, `college`, `semester`, `section`) with format constraints (`004_update_student_profile_fields.sql`).
- [x] Restrict public registration strictly to students (`005_student_registration_and_profile_sync.sql`).
- [x] Audit logs engine with automated triggers for key mutating actions (`006_create_audit_logs.sql`).
- [x] Class Teacher scoped permissions (`007_class_teacher_permissions_and_scope.sql`).
- [x] Student dispute & correction requests table and review RPCs (`008_student_correction_requests.sql`).
- [x] Institutional configuration and administrative role controls (`009_admin_system_and_config.sql`).
- [x] Coordinator student contact information update RPC (`010_coordinator_student_profile_update.sql`).
- [x] Admin user provisioning Edge Function (`supabase/functions/admin-provision-user`).

## Phase 2.1 – Persistent Announcements & Circulars
- [x] Migration `011_announcements_and_circulars.sql` with audience role targeting, category, and priority.
- [x] RLS policies with college/classroom/subject isolation.
- [x] API helper suite (`listAnnouncements`, `insertAnnouncement`, `deleteAnnouncement`).
- [x] UI connection in `AnnouncementsView` with loading, empty, and error states.

## Phase 2.2 – Persistent Alerts & In-App Notifications
- [x] Migration `012_notifications.sql` with notification classification, severity, and related academic records.
- [x] Fail-closed RLS policies for student self-access and teacher classroom-subject scoping.
- [x] Read status synchronization (`read_at`, `is_read`).
- [x] API helper suite (`listNotifications`, `markNotificationAsRead`, `markAllNotificationsAsRead`, etc.).
- [x] AppLayout notification drawer integration with unread badge and dismissal.

## Phase 2.3 – Persistent Assignments & Assignment Management
- [x] Migration `013_assignments.sql` creating `public.assignments` and `public.assignment_submissions`.
- [x] Automatic late detection (`is_late`) and max marks constraints.
- [x] Security Definer triggers for assignment authoring and student enrollment validation.
- [x] Supabase Storage private bucket (`assignments`) configuration and RLS policies for attachments and submissions.
- [x] Storage and CRUD API helper suite in `src/lib/supabase/api.ts`.
- [x] Integration into `StudentViews`, `ClassTeacherViews`, and `TeacherViews` with loading, empty, error, and retry states.

## Remaining Manual Cloud Deployment Steps
*Note: As per project rules, migrations are never deployed automatically to the remote database.*
- [ ] Apply `001` through `013` migrations in Supabase Cloud SQL Editor (in sequential order).
- [ ] Deploy Edge Function `admin-provision-user` via Supabase CLI (`supabase functions deploy admin-provision-user`).
- [ ] Verify private Storage bucket `assignments` exists in Supabase Dashboard.
- [ ] Configure Supabase Auth redirect URLs to whitelist localhost and production URLs.

## Next Planned Phases
- [ ] **Phase 3: Automated Attendance Intelligence & VTU Form A PDF Generator**
  - Edge Function / DB trigger to auto-generate shortage alerts when attendance falls below 75%.
  - Export VTU Form A attendance condonation registers to PDF/Excel.
  - Automated SMS/Email gateway for guardian alerts.
- [ ] **Phase 4: Multi-Tenant Scale & Mobile PWA**
  - Complete multi-college isolation verification.
  - PWA manifest and service worker caching for offline ledger viewing.
  - End-to-end browser tests in CI/CD pipeline.
