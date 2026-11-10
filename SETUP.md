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

1. **Migration 001**: Open `supabase/migrations/001_initial_schema.sql`, paste the full contents into the editor, and click **Run**.
   - *Verifies*: Creates 10 core tables, RLS policies, trigger `handle_new_auth_user()`, and join RPC functions.
2. **Migration 002**: Open `supabase/migrations/002_add_department_to_profiles.sql`, paste and click **Run**.
   - *Verifies*: Adds `department` to `public.profiles` and updates the signup trigger.
3. **Migration 003**: Open `supabase/migrations/003_fix_classrooms_and_profile_permissions.sql`, paste and click **Run**.
   - *Verifies*: Grants schema usage to `anon` and `authenticated`, recreates `classrooms_public` with `security_invoker = false`, and grants execution privileges on helper functions.
4. **Migration 004**: Open `supabase/migrations/004_update_student_profile_fields.sql`, paste and click **Run**.
   - *Verifies*: Adds `usn`, `phone`, `college`, `semester`, and `section` columns with validation constraints and unique index on `upper(trim(usn))`. Installs `protect_profile_fields()` trigger to prevent non-admins from changing roles or students from overwriting verified USNs.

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

