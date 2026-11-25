# Academio — Local Development & Supabase Setup Guide

## 1. System Prerequisites

Before configuring Academio, ensure your local development environment meets the following specifications:
- **Node.js**: `v20.x` or higher (tested on Node `v24.x`).
- **Package Manager**: `npm` (v10+) or `bun` (v1.2+).
- **Git**: Installed and configured.
- **Modern Browser**: Chrome, Firefox, Safari, or Edge with modern JavaScript enabled.
- **Supabase Cloud Account**: (Free tier is fully sufficient).

---

## 2. Local Repository Installation

```bash
# 1. Clone the repository
git clone <repository-url>
cd Academio

# 2. Install dependencies
npm install
```

---

## 3. Environment Variable Configuration

Create a local environment file in the project root:
```bash
cp .env.example .env.local
```

### 3.1 Live Cloud Mode Configuration
Populate `.env.local` with your Supabase credentials:
```env
VITE_SUPABASE_URL=https://<your-project-id>.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```
*(Never commit `.env.local` to version control).*

### 3.2 Offline Demo Sandbox Mode
To run without connecting to Supabase:
- Leave `.env.local` empty or omit the file.
- Academio will automatically detect the absence of credentials and run entirely in-memory with pre-loaded mock data.

---

## 4. Supabase Cloud Configuration (Live Mode)

Follow these steps in your [Supabase Dashboard](https://app.supabase.com):

### Step 4.1: Retrieve API Credentials
1. Navigate to **Project Settings** (gear icon) → **API**.
2. Copy the **Project URL** and paste it as `VITE_SUPABASE_URL`.
3. Copy the **Project API Keys** → `anon` `public` key and paste it as `VITE_SUPABASE_ANON_KEY`.

### Step 4.2: Execute Database Migrations
Open the **SQL Editor** in your Supabase dashboard and execute the following migration files in strict sequential order:

1. **Migration 001**: `supabase/migrations/001_initial_schema.sql`
   - *Creates*: 10 core tables, RLS policies, trigger `handle_new_auth_user()`, and join RPC functions.
2. **Migration 002**: `supabase/migrations/002_add_department_to_profiles.sql`
   - *Adds*: `department` column to `public.profiles` and updates signup trigger.
3. **Migration 003**: `supabase/migrations/003_fix_classrooms_and_profile_permissions.sql`
   - *Grants*: Schema usage to `anon` and `authenticated`, creates `classrooms_public` with `security_invoker = false`.
4. **Migration 004**: `supabase/migrations/004_update_student_profile_fields.sql`
   - *Adds*: `usn`, `phone`, `college`, `semester`, and `section` columns with constraints and triggers.
5. **Migration 005**: `supabase/migrations/005_student_registration_and_profile_sync.sql`
   - *Enforces*: Zero client escalation, sets role hardcoded to `'student'`.
6. **Migration 006**: `supabase/migrations/006_create_audit_logs.sql`
   - *Creates*: `public.audit_logs` and automated triggers for role changes, faculty assignments, and admissions.
7. **Migration 007**: `supabase/migrations/007_class_teacher_permissions_and_scope.sql`
   - *Scopes*: Class teacher permissions to assigned sections.
8. **Migration 008**: `supabase/migrations/008_student_correction_requests.sql`
   - *Creates*: `public.correction_requests` and `respond_to_correction_request` RPC.
9. **Migration 009**: `supabase/migrations/009_admin_system_and_config.sql`
   - *Creates*: `public.academic_config` and administrative management functions.
10. **Migration 010**: `supabase/migrations/010_coordinator_student_profile_update.sql`
    - *Installs*: `coordinator_update_student_profile` RPC for safe contact detail updates.
11. **Migration 011**: `supabase/migrations/011_announcements_and_circulars.sql`
    - *Creates*: `public.announcements` table with role targeting, category, and college boundary checks.
12. **Migration 012**: `supabase/migrations/012_notifications.sql`
    - *Creates*: `public.notifications` table with read tracking (`is_read`, `read_at`) and strict recipient isolation.
13. **Migration 013**: `supabase/migrations/013_assignments.sql`
    - *Creates*: `public.assignments`, `public.assignment_submissions`, and private Storage bucket `assignments`.

### Step 4.3: Configure Supabase Storage
1. Navigate to **Storage** in your Supabase Dashboard.
2. Confirm that the **`assignments`** bucket exists (created automatically by Migration 013).
3. Ensure the bucket is marked as **Private**. RLS policies installed by Migration 013 manage read/write access.
4. Verify folder permissions:
   - `attachments/{assignment_id}/...` for faculty/admin uploads.
   - `submissions/{assignment_id}/{student_id}/...` for student solutions.

### Step 4.3: Configure Supabase Auth Redirects
1. Navigate to **Authentication** → **URL Configuration**.
2. Set **Site URL** to:
   ```text
   http://localhost:3000
   ```
3. In **Redirect URLs**, add:
   ```text
   http://localhost:3000
   http://localhost:3000/**
   ```
4. Click **Save**.

### Step 4.4: Email Confirmation Settings
1. Navigate to **Authentication** → **Providers** → **Email**.
2. If **Confirm email** is enabled:
   - Newly registered students must click the verification link sent to their inbox before logging in.
   - For production, configure a custom SMTP provider (Resend, SendGrid, Amazon SES) because Supabase's built-in email service is rate-limited to 3 emails per hour.
3. If **Confirm email** is disabled (useful for fast local testing):
   - Users are immediately verified upon registration and can log in instantly with their password.

### Step 4.5: Create Initial Administrator Account
1. Launch the app (`npm run dev`) and register a new account on the signup page.
2. Open the Supabase **SQL Editor** and run the following command to promote that user to Administrator:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE id = (
     SELECT id FROM auth.users WHERE email = 'your-registered-email@example.com'
   );
   ```

---

## 5. Running the Application

### Development Server
```bash
npm run dev
```
The application will launch on [http://localhost:3000](http://localhost:3000).

### Code Validation & Linting
Run TypeScript checks:
```bash
node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
```

### Production Build
Test the production Vite bundle:
```bash
npm run build
```
Preview the built artifacts:
```bash
npm run preview
```

---

## 6. Verification Checklist

- [ ] `.env.local` exists with valid `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- [ ] Tables exist in Supabase Table Editor: `profiles`, `classrooms`, `subjects`, `attendance_records`, `ia_marks`.
- [ ] `classrooms_public` view exists and can be queried without permission errors.
- [ ] Sign-up creates a row in `public.profiles` with `role = 'student'`.
- [ ] App launches at `http://localhost:3000` without console errors.

