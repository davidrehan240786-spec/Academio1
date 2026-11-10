# Academio — Development Roadmap & Implementation Plan

## 1. Project Phasing & Milestone Overview

Academio follows a structured, milestone-driven development trajectory transitioning from a standalone mock prototype to a fully persistent, cloud-native academic intelligence SaaS:

```mermaid
flowchart LR
    P1[Phase 1: Foundation & Prototype] --> P2[Phase 2: Supabase Core Schema]
    P2 --> P3[Phase 3: Auth Hardening & Verification]
    P3 --> P4[Phase 4: Extended Cloud Persistence]
    P4 --> P5[Phase 5: Automated Alert Engine]
    P5 --> P6[Phase 6: Multi-Tenant Scale & Mobile]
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
*Status: COMPLETED (100%)*
- [x] Author `001_initial_schema.sql` defining 10 core tables: `profiles`, `classrooms`, `subjects`, `class_teacher_assignments`, `subject_teacher_assignments`, `student_enrollments`, `join_requests`, `attendance_records`, `ia_marks`, `assignment_marks`.
- [x] Implement PL/pgSQL stored procedures for secret join code verification (`request_classroom_join`) and coordinator response (`respond_to_join_request`).
- [x] Enable PostgreSQL Row-Level Security (RLS) on all tables with granular role policies.
- [x] Author `002_add_department_to_profiles.sql` adding `department` column to `public.profiles` and updating the signup trigger.
- [x] Author `003_fix_classrooms_and_profile_permissions.sql` resolving PostgREST schema usage and creating `classrooms_public` with `security_invoker = false`.
- [x] Build TypeScript database interface types (`src/lib/supabase/types.ts`) and two-way mapper layer (`src/lib/mappers.ts`).
- [x] Build complete data access helper suite (`src/lib/supabase/api.ts`).

### Phase 3: Authentication Security & Email Verification Flow
*Status: CURRENT (In Progress / Verification Blocked on Cloud SMTP)*
- [x] Restrict public registration strictly to `student` role; strip all client-side role selector controls.
- [x] Implement sanitization (`email.trim()`) and enforce email-only login (disallowing USN for password auth).
- [x] Build dedicated Email Verification screen in `animated-characters-login-page.tsx` displaying the registered email, resend cooldown timer (60s), and instruction cards.
- [x] Wire `supabase.auth.resend()` for confirmation link dispatch.
- [x] Implement PKCE authorization code exchange (`exchangeCodeForSession(code)`) in `AppContext.tsx` for seamless email link redirect returns.
- [x] Lock role routing in live mode to prevent authenticated students from opening demo teacher dashboards.
- [ ] *Pending Verification*: Verify Supabase Cloud SMTP delivery and confirm redirect URL whitelist in project dashboard (`http://localhost:3000` / production domain).
- [ ] *Pending Verification*: Verify live login after email confirmation returns HTTP 200 and establishes valid session without 400 Bad Request.

### Phase 4: Extended Cloud Persistence
*Status: PLANNED (Next Up)*
- [ ] Author migration `004_extended_features.sql` to add missing tables:
  - `public.colleges` (institutional hierarchy and contact data).
  - `public.academic_alerts` (persistent tracking of attendance shortages and IA decline).
  - `public.correction_requests` (student discrepancy claims and resolution logs).
  - `public.announcements` (college circulars and urgent notices).
  - `public.audit_logs` (administrative audit trail).
- [ ] Update `src/lib/supabase/types.ts` and `src/lib/mappers.ts` for new entities.
- [ ] Replace remaining mock state in `AppContext.tsx` with live queries against the extended tables.
- [ ] Implement image file uploads for profile avatars using Supabase Storage buckets (`avatars`).

### Phase 5: Automated Attendance & Intelligence Engine
*Status: PLANNED*
- [ ] Create PostgreSQL triggers or Supabase Edge Functions to automatically evaluate attendance percentages and insert `academic_alerts` when attendance drops below 75%.
- [ ] Implement automated email / SMS alerts to student guardians and mentors upon critical shortage detection.
- [ ] Build automated export module generating official VTU Condonation / Form A attendance registers in PDF and Excel formats.
- [ ] Build Class Teacher bulk attendance import via CSV upload with schema validation.

### Phase 6: Multi-Tenant Scale, Mobile PWA & Production Hardening
*Status: PLANNED*
- [ ] Implement Progressive Web App (PWA) manifest and service worker caching for offline ledger viewing.
- [ ] Multi-tenant isolation ensuring faculty from College A cannot discover or query data from College B.
- [ ] End-to-end automated testing suite with Playwright and GitHub Actions CI pipeline.
- [ ] Production deployment to Vercel with custom domain and edge SSL termination.

---

## 3. Immediate Action Items (Priority Matrix)

| Priority | Task | Target File | Impact |
| :--- | :--- | :--- | :--- |
| **P0** | Verify Cloud SMTP & Auth Redirect URLs in Supabase Dashboard | Supabase Console | Unblocks live email verification and login |
| **P1** | Draft Migration `004` for Alerts, Announcements, and Corrections | `supabase/migrations/` | Eliminates reliance on mock data for alerts |
| **P1** | Connect AppContext Correction Request actions to Supabase | `src/context/AppContext.tsx` | Enables live student dispute resolution |
| **P2** | Supabase Storage Bucket setup for profile pictures | `supabase/` | Allows faculty and students to upload avatars |
| **P3** | PDF Report Generation for VTU Attendance Formats | `src/components/` | Streamlines official semester-end submissions |

