# TODO – Academio Backend Development Plan (Supabase)

## Phase 1 – Foundation
- [ ] Initialise Supabase project (local Docker or remote).
- [ ] Create `supabase/` directory with `migrations/` and `functions/`.
- [ ] Write initial migration (`001_initial_schema.sql`) defining tables, FK relationships, UNIQUE constraints and enabling RLS.
- [ ] Push migrations (`supabase db push`).
- [ ] Verify Supabase Auth is linked and JWT contains custom `role` claim.

## Phase 2 – Auth & Profiles
- [ ] Use **Supabase `auth.users`** for password storage – no custom password fields.
- [ ] Create `profiles` table (one‑to‑one with `auth.users.id`) storing `role`, `display_name`, `avatar_url`.
- [ ] Create `teacher_profiles` and `student_profiles` extending `profiles` with role‑specific FK columns.
- [ ] Write RLS policies for self‑read, self‑update (excluding `role`), and admin full access.
- [ ] Add tests ensuring a user cannot change their own `role`.

## Phase 3 – Administration (Admin Policies)
- [ ] Admin‑only RLS for full CRUD on **all** tables.
- [ ] Edge Function for bulk user import (uses service‑role key).
- [ ] Insert audit log entries on every mutating operation (via DB triggers or Edge Functions).
- [ ] Verify admin dashboard can manage users, teachers, students, classrooms, and settings.

## Phase 4 – Academic Management
- [ ] RLS for class‑teacher assignments – teachers can read/write only rows belonging to their assigned classroom.
- [ ] RLS for subject‑teacher assignments – teachers can read/write only rows for subjects they teach.
- [ ] Edge Functions for join‑request workflow (`approve_join_request`, `reject_join_request`).
- [ ] Policies for attendance, IA assessments, IA marks, assignments, assignment marks (write limited to assigned teachers, read for relevant students/admin).
- [ ] Enforce UNIQUE constraints on:
  - `attendance_records (session_id, student_profile_id)`
  - `ia_marks (assessment_id, student_profile_id)`
  - `assignment_marks (assignment_id, student_profile_id)`
  - `student_enrollments (student_profile_id, classroom_id)`
  - `join_requests (student_profile_id, classroom_id)`
  - `classrooms.join_code` (unique code per classroom)
- [ ] Implement `classroom_academic_settings` and `subject_academic_settings` tables with proper FK (no polymorphic column).
- [ ] Tests for each RLS scenario and constraint violation.

## Phase 5 – Monitoring & Alerts
- [ ] Scheduler‑triggered Edge Function `generate_alerts` to evaluate thresholds and insert rows into `academic_alerts`.
- [ ] RLS for alerts: students see own alerts, teachers see alerts for their classes, admin sees all.
- [ ] Reporting Edge Function `export_report` (CSV/PDF) for attendance, IA, assignments, student summaries; store output in Supabase Storage and return download URL.

## Phase 6 – Integration & Frontend Update ✅ (Completed Codebase Integration)

### Completed
- [x] Created `src/lib/supabase/client.ts` — singleton Supabase client using env vars with safe unconfigured fallback.
- [x] Created `src/lib/supabase/types.ts` — TypeScript types for all 10 tables, views, and 8 RPC functions.
- [x] Created `src/lib/supabase/auth.ts` — signIn, signUp, signOut, getCurrentUser, onAuthStateChange, getMyRole.
- [x] Created `src/lib/supabase/api.ts` — full CRUD helpers for all tables + RPC wrappers for join requests.
- [x] Created `src/lib/supabase/index.ts` — barrel export.
- [x] Created `src/lib/mappers.ts` — DB row ↔ frontend type converters, attendance/IA/assignment aggregation helpers.
- [x] Added `@supabase/supabase-js` to `package.json`.
- [x] Updated `.env.example` with Supabase URL and anon key instructions.
- [x] Created `INTEGRATION.md` — full developer guide.
- [x] Wired `AppContext.tsx` with Supabase Auth state (`currentUser`, `login`, `register`, `logout`).
- [x] Replaced mock data with automatic Supabase data fetching (`classrooms`, `subjects`, `profiles`, `join_requests`).
- [x] Wired classroom join request RPC into Student dashboard (`StudentViews.tsx`).
- [x] Added live Supabase connection status indicator and manual refresh button to `AppLayout.tsx`.
- [x] Implemented loading, error, and empty states across auth, data fetching, and dashboard flows.
- [x] Verified all 4 role views (Admin, Class Teacher, Subject Teacher, Student) remain intact and operational.

### Remaining Deployment / Live Cloud Steps (Requires User Supabase Credentials)
- [ ] Run package manager install (`pnpm install` / `npm install`) on host machine with internet access.
- [ ] Create `.env.local` with real `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- [ ] Apply `supabase/migrations/001_initial_schema.sql` in Supabase SQL Editor.
- [ ] Promote first admin user via SQL in Supabase dashboard.
- [ ] End-to-end test all four roles against live Supabase Cloud project.

### Schema Gaps & Additional Migrations
- [x] Migration 002: Add `department` column to `profiles` and update auth trigger to copy `department` from metadata.
- [ ] Add `usn`, `branch`, `phone` columns to `profiles`.
- [ ] Create `colleges` table; add `college_id` FK to `profiles` and `classrooms`.
- [ ] Create `announcements`, `correction_requests`, `academic_alerts` tables.
- [ ] Create `subject_assessment_configs` table.
- [ ] Create audit log table.

## Phase 7 – Security Review & CI
- [ ] Comprehensive RLS coverage tests (attempt unauthorized access for each role).
- [ ] Set up GitHub Actions to lint migrations, run Supabase CLI checks, and test Edge Functions.
- [ ] Docker‑Compose for local Supabase stack in CI pipeline.
- [ ] Ensure `SUPABASE_SERVICE_ROLE_KEY` is only used inside Edge Functions and never checked into repo.

## Phase 8 – Documentation & Deployment
- [ ] Finalise README with Supabase deployment steps and environment setup.
- [ ] Optional Docker‑Compose file for local development.
- [ ] Deploy all Edge Functions to Supabase production.
- [ ] Publish storage bucket configuration for future assets.
- [ ] Conduct final QA and acceptance testing.

## Ongoing Tasks
- [ ] Continuous linting (`eslint`/`prettier`) for frontend and Edge Functions.
- [ ] Code coverage >80% for Edge Function unit tests.
- [ ] Monitor RLS policy updates as new features are added.
