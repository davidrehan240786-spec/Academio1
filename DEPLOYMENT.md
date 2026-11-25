# Academio — Production Deployment & Operations Guide

This guide provides institutional system administrators, DevOps engineers, and cloud architects with the complete specifications to deploy, configure, secure, and maintain **Academio** in an institutional college environment.

---

## 1. System Architecture Overview

Academio uses a modern, cloud-native architecture optimized for zero client-side privilege escalation, multi-tenant college isolation, and offline capability:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Client Layer (Browser & PWA)                    │
│   • React 19 + TypeScript + Tailwind CSS                               │
│   • Progressive Web App (PWA) with Service Worker (/sw.js)             │
│   • Client-side Zero-Trust Role Hydration strictly from profiles.role   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTPS / WSS
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                          Supabase Cloud Platform                       │
│  ┌───────────────────────┐  ┌───────────────────────┐  ┌─────────────┐ │
│  │      GoTrue Auth      │  │     PostgreSQL 15     │  │   Storage   │ │
│  │ • Email verification  │  │ • RLS Enforced (All)  │  │ • Asg files │ │
│  │ • Password reset      │  │ • 16 Migrations       │  │ • Solutions │ │
│  │ • JWT Session tokens  │  │ • Security Definers   │  │             │ │
│  └───────────────────────┘  └───────────────────────┘  └─────────────┘ │
│                                   │                                    │
│  ┌────────────────────────────────┴──────────────────────────────────┐ │
│  │             Edge Functions (Serverless Deno Runtime)              │ │
│  │ • admin-provision-user (Elevated Service-Role User Provisioning)  │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Complete Database Migration Sequence (001–016)

All migrations are located in `supabase/migrations/` and must be applied in sequential numerical order in your Supabase project's SQL Editor or via Supabase CLI (`supabase db push`):

| Sequence | Migration File | Scope & Impact |
|---|---|---|
| **001** | `001_initial_schema.sql` | Core schema: `profiles`, `classrooms`, `subjects`, `attendance_records`, `ia_marks`, `assignment_marks`, assignments, enrollments, and initial RLS policies. |
| **002** | `002_add_department_to_profiles.sql` | Adds institutional `department` column to `public.profiles`. |
| **003** | `003_fix_classrooms_and_profile_permissions.sql` | Introduces sanitized `classrooms_public` view (excluding secret `join_code`) and profile access grants. |
| **004** | `004_update_student_profile_fields.sql` | Adds `usn`, `phone`, `college`, `semester`, `section` to `profiles`; enforces USN format validation check constraint. |
| **005** | `005_student_registration_and_profile_sync.sql` | Trigger `handle_new_auth_user()` hardcoding public registration strictly to `role = 'student'`. |
| **006** | `006_create_audit_logs.sql` | Comprehensive institutional audit trail (`public.audit_logs`) and immutable logging RPC. |
| **007** | `007_class_teacher_permissions_and_scope.sql` | Coordinator permissions: join request approvals, classroom roster oversight, and scope validation. |
| **008** | `008_student_correction_requests.sql` | Student academic dispute ticketing system (`public.student_correction_requests`) with teacher resolution flow. |
| **009** | `009_admin_system_and_config.sql` | Administrative control suite: singleton `public.academic_config`, account suspension/deactivation, and faculty allocation. |
| **010** | `010_coordinator_student_profile_update.sql` | RPC `coordinator_update_student_profile` enabling Class Teachers to correct phone and display name without touching academic attributes. |
| **011** | `011_announcements_and_circulars.sql` | Institutional announcements, circulars, and departmental broadcasts with college tenant scoping (`college_id`). |
| **012** | `012_notifications.sql` | Persistent in-app notifications (`public.notifications`) with strict recipient RLS and read-state synchronization. |
| **013** | `013_assignments.sql` | Assignment management (`public.assignments`, `public.assignment_submissions`) and Supabase Storage integration. |
| **014** | `014_attendance_intelligence_and_vtu_analytics.sql` | Automated attendance calculation triggers (<75% warning, <65% critical), IA decline detection, and deduplication. |
| **015** | `015_multi_tenant_isolation.sql` | Enforces college-level data isolation across classrooms, subjects, faculty, and student rosters. |
| **016** | `016_institutional_profile_and_production_config.sql` | Extends `academic_config` with college identity, code, affiliation, contact details, and department list. |

---

## 3. Supabase Edge Function Deployment

### `admin-provision-user`
This Edge Function securely provisions faculty, coordinator, and student accounts directly using Supabase's server-side Admin Auth API without exposing `SUPABASE_SERVICE_ROLE_KEY` to clients.

#### Deployment Command:
```bash
# Link your local CLI to your remote Supabase project
supabase link --project-ref <your-project-id>

# Deploy the function
supabase functions deploy admin-provision-user --no-verify-jwt
```

#### Secrets Configuration:
Ensure the following secret is set in your Supabase project (Dashboard $\rightarrow$ Edge Functions $\rightarrow$ Secrets):
- `SUPABASE_SERVICE_ROLE_KEY`: Service role secret from API settings.
- `ALLOWED_ORIGINS`: Optional comma-separated origins (e.g. `https://academio.college.edu,https://academio.vercel.app`).

---

## 4. Supabase Storage Setup

Academio requires two storage buckets configured in **Supabase Dashboard** $\rightarrow$ **Storage**:

1. **`assignment-attachments`** (Public or Authenticated Read):
   - **Allowed MIME types**: `application/pdf`, `image/*`, `application/zip`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
   - **Max file size**: 25 MB
   - **Policies**: Configured automatically via Migration 013 (Teachers/Admins upload; Enrolled students read).

2. **`student-submissions`** (Private / Restricted Read):
   - **Allowed MIME types**: `application/pdf`, `image/*`, `application/zip`, `text/plain`
   - **Max file size**: 25 MB
   - **Policies**: Configured automatically via Migration 013 (Students upload own files; Teachers read enrolled submissions).

---

## 5. Institutional SMTP & Authentication Settings

To ensure students and faculty receive official institutional emails:
1. Navigate to **Supabase Dashboard** $\rightarrow$ **Authentication** $\rightarrow$ **SMTP Settings**.
2. Enable **Enable Custom SMTP**.
3. Fill in your college mail server credentials (e.g. Google Workspace SMTP relay, SendGrid, Amazon SES):
   - **Sender Email**: `academio-noreply@college.edu`
   - **Sender Name**: `Academio Academic Portal`
   - **Host**: `smtp.gmail.com` (or provider host)
   - **Port**: `587` (TLS)
4. Under **URL Configuration**:
   - **Site URL**: `https://academio.college.edu`
   - **Redirect URLs**:
     - `https://academio.college.edu/*`
     - `https://academio.college.edu/`
     - `http://localhost:3000/*` (for local development)

---

## 6. Environment Variables Reference

Create a `.env.production` file for your production hosting deployment:

```bash
# Production Supabase API Configuration
VITE_SUPABASE_URL=https://<your-project-id>.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

> [!CAUTION]
> **Zero Service-Role Key Exposure Mandate**:
> Never put `SUPABASE_SERVICE_ROLE_KEY` in `.env`, `.env.production`, or frontend bundle variables. It must only reside in Supabase Edge Functions.

---

## 7. Database Backup & Disaster Recovery Runbook

### Automated Nightly Logical Backups:
```bash
# Run logical pg_dump backup (PostgreSQL 15+)
pg_dump -h db.<project-ref>.supabase.co \
        -U postgres \
        -d postgres \
        -Fc \
        -f "academio_backup_$(date +%Y%m%d_%H%M%S).dump"
```

### Point-In-Time-Recovery (PITR):
1. In Supabase Dashboard, navigate to **Database** $\rightarrow$ **Backups**.
2. Point-in-time recovery allows rolling back database state to any specific minute within the retention window.
3. To restore from a logical dump:
   ```bash
   pg_restore -h db.<project-ref>.supabase.co \
              -U postgres \
              -d postgres \
              --clean --if-exists \
              academio_backup_YYYYMMDD_HHMMSS.dump
   ```

---

## 8. PWA Installation & Cache Invalidation

1. **Android / Chrome / Edge Installation:**
   - On visiting `https://academio.college.edu`, the browser automatically detects `manifest.webmanifest`.
   - The user can click "Install" on the dismissible in-app banner or browser address bar prompt.
2. **Offline Mode:**
   - Static assets and application shell load instantly from `CacheStorage` via `/sw.js`.
   - Authentication requests are never cached to guarantee zero token leakage.
3. **Updating Production Code:**
   - On deploying a new build, Vite generates unique content-hashed chunk names (`index-<hash>.js`).
   - The Service Worker detects changed precache assets and automatically claims client windows on reload.
