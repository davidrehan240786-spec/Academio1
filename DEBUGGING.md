# Academio — Diagnostic & Troubleshooting Manual

## 1. Quick Diagnostic Decision Tree

```mermaid
flowchart TD
    Start[Issue Encountered] --> AuthIssue{Authentication Error?}
    AuthIssue -- Yes --> Err400{HTTP 400 Bad Request?}
    Err400 -- Yes --> CheckConfirm[Check email_not_confirmed in Auth.md]
    Err400 -- No --> Err401{HTTP 401 / 403 Forbidden?}
    Err401 -- Yes --> CheckPerms[Check Schema Grants & RLS in Database.md]
    AuthIssue -- No --> DataIssue{Data / Role Mismatch?}
    DataIssue -- Yes --> CheckRole[Inspect AppContext Role & Dual-Mode State]
    DataIssue -- No --> BuildIssue[Run tsc --noEmit and npm run build]
```

---

## 2. Common Failure Modes & Solutions

### 2.1 Issue: Sign-In Fails with HTTP 400 (`email_not_confirmed`)
- **Symptoms**: After registering, entering valid credentials into the login form returns an error: *"Please verify your email address before signing in."* Console network tab shows `POST /auth/v1/token?grant_type=password` returning HTTP 400 with `{"error":"invalid_grant","error_description":"Email not confirmed"}`.
- **Root Cause**: The Supabase Cloud project has **Confirm email** enabled in **Authentication** → **Providers** → **Email**. GoTrue rejects password authentication until the user verifies their email address via the link.
- **Diagnostics**:
  1. Inspect `auth.users` in Supabase SQL Editor:
     ```sql
     SELECT id, email, confirmed_at, email_confirmed_at
     FROM auth.users
     WHERE email = 'student@example.com';
     ```
  2. If `email_confirmed_at` is `NULL`, the email has not been confirmed.
- **Resolution**:
  - **Option A (Standard)**: Instruct the user to check their inbox or click "Resend Confirmation Email" on the Academio verification screen.
  - **Option B (Immediate Local Dev Bypass)**: Manually confirm the user via SQL:
    ```sql
    UPDATE auth.users
    SET email_confirmed_at = now()
    WHERE email = 'student@example.com';
    ```
  - **Option C (Project Configuration)**: In Supabase Dashboard → Authentication → Providers → Email, uncheck **Confirm email** and click Save.

---

### 2.2 Issue: Permission Denied (42501) on `classrooms_public` or `profiles`
- **Symptoms**: On application load, console logs show: `Failed to load resource: the server responded with a status of 401` or `permission denied for view classrooms_public`.
- **Root Cause**: Missing schema-level usage grants for the PostgreSQL `anon` and `authenticated` roles, or view definition using `security_invoker = true` where the caller lacked read access to the underlying table.
- **Resolution**:
  Execute Migration `003` in the Supabase SQL Editor:
  ```sql
  GRANT USAGE ON SCHEMA public TO anon, authenticated;
  
  CREATE OR REPLACE VIEW public.classrooms_public
  WITH (security_invoker = false)
  AS
  SELECT id, name, semester, section, academic_year, status, created_at, updated_at
  FROM public.classrooms
  WHERE status = 'active';

  GRANT SELECT ON public.classrooms_public TO anon, authenticated;
  GRANT SELECT, UPDATE ON public.profiles TO authenticated;
  ```

---

### 2.3 Issue: Student Account Opens Demo Teacher Dashboard ("Prof. Ananya Sharma")
- **Symptoms**: A registered student logs in, but the application displays the Class Teacher dashboard for "Prof. Ananya Sharma".
- **Root Cause**: `AppContext.tsx` previously restored a stale demo role (`class_teacher`) from browser local storage even after authenticating a live Supabase session.
- **Resolution**:
  - `AppContext.tsx` was fixed to strictly lock `currentRole = dbRoleToFrontend(profile.role)` whenever `isSupabaseConfigured` is true and a valid user session is loaded.
  - To clear any lingering local storage keys in your browser:
    ```javascript
    localStorage.clear();
    sessionStorage.clear();
    location.reload();
    ```

---

### 2.4 Issue: Email Redirect Fails / "Invalid or Expired Auth Code"
- **Symptoms**: Clicking the email verification link in an inbox redirects to `http://localhost:3000/?code=...`, but the user is not signed in and an error appears.
- **Root Cause**:
  1. The **Site URL** or **Redirect URLs** in Supabase Auth settings do not match the originating origin (`http://localhost:3000`).
  2. The confirmation link was clicked multiple times; GoTrue PKCE authorization codes are one-time use tokens.
- **Resolution**:
  1. In Supabase Dashboard → **Authentication** → **URL Configuration**, set:
     - Site URL: `http://localhost:3000`
     - Additional Redirect URLs: `http://localhost:3000` and `http://localhost:3000/**`
  2. If the code has expired, open the Academio login page, go to "Verify Email", and click "Resend Confirmation Email".

---

### 2.5 Issue: Registration Fails with HTTP 500 (Trigger Failure)
- **Symptoms**: Submitting the registration form returns: `Database error saving new user`.
- **Root Cause**: The trigger `handle_new_auth_user()` attempted to insert into `public.profiles.department` before Migration `002` was applied, or lacked rights.
- **Resolution**:
  Ensure Migration `002` has been executed:
  ```sql
  ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS department text;
  ```

---

## 3. Useful SQL Diagnostic Scripts

Run these in the **Supabase SQL Editor** to inspect system health:

### Check User Role & Profile Sync
```sql
SELECT 
    u.id, 
    u.email, 
    u.email_confirmed_at, 
    p.display_name, 
    p.role, 
    p.department
FROM auth.users u
LEFT JOIN public.profiles p ON u.id = p.id
ORDER BY u.created_at DESC;
```

### Inspect Classroom Roster & Enrollment Counts
```sql
SELECT 
    c.name, 
    c.semester, 
    c.section, 
    COUNT(se.student_id) AS enrolled_students
FROM public.classrooms c
LEFT JOIN public.student_enrollments se ON c.id = se.classroom_id
GROUP BY c.id, c.name, c.semester, c.section;
```

### Check Active Join Requests
```sql
SELECT 
    jr.id, 
    c.name AS classroom_name, 
    p.display_name AS student_name, 
    jr.status, 
    jr.requested_at
FROM public.join_requests jr
JOIN public.classrooms c ON jr.classroom_id = c.id
JOIN public.profiles p ON jr.student_id = p.id
ORDER BY jr.requested_at DESC;
```

