# Academio — Authentication & Role Security Specification

## 1. Authentication Architecture Overview

Academio's identity layer is built upon **Supabase GoTrue** (OAuth2 / OpenID Connect compliant authentication server) supporting **Proof Key for Code Exchange (PKCE)**:

```mermaid
sequenceDiagram
    autonumber
    actor User as Student
    participant Browser as React App (UI)
    participant GoTrue as Supabase Auth (GoTrue)
    participant DB as PostgreSQL 15+

    User->>Browser: Enters email, password, name, department
    Browser->>GoTrue: supabase.auth.signUp(email, pass, meta)
    GoTrue->>DB: INSERT into auth.users
    DB->>DB: Trigger handle_new_auth_user() creates profiles row (role='student')
    GoTrue-->>Browser: Returns data (user created, session=null if confirmation required)
    Browser->>Browser: Displays "Verify Email" screen with 60s cooldown
    GoTrue-->>User: Dispatches Confirmation Email with PKCE code link
    User->>Browser: Clicks link returning to http://localhost:3000/?code=...
    Browser->>GoTrue: supabase.auth.exchangeCodeForSession(code)
    GoTrue-->>Browser: Issues access_token & refresh_token
    Browser->>DB: fetchProfile(user.id)
    DB-->>Browser: Returns Profile { role: 'student', department: 'CSE' }
    Browser->>User: Opens Student Dashboard
```

---

## 2. Public Registration Security & Role Lockdown

### 2.1 Principle of Least Privilege
Public registration must **strictly and exclusively create Student accounts**:
- **Frontend Enforcement**: The registration interface (`src/components/ui/animated-characters-login-page.tsx`) contains no role selectors, radio options, or hidden role fields.
- **Payload Sanitization**: `signUp()` in `src/lib/supabase/auth.ts` does not pass any role attribute in `raw_user_meta_data`.
- **Database Engine Lockdown**: The PostgreSQL trigger function `handle_new_auth_user()` ignores any role metadata submitted by the client and hardcodes `'student'`:
  ```sql
  INSERT INTO public.profiles (id, display_name, role, department)
  VALUES (
      NEW.id,
      ...,
      'student', -- Strict default
      NULLIF(trim(NEW.raw_user_meta_data ->> 'department'), '')
  )
  ON CONFLICT (id) DO NOTHING;
  ```

### 2.2 Department Capture
Registration requires the student to select their engineering department from a standardized list:
- Computer Science and Engineering (CSE)
- Information Science and Engineering (ISE)
- Artificial Intelligence and Machine Learning (AIML)
- Electronics and Communication Engineering (ECE)
- Electrical and Electronics Engineering (EEE)
- Mechanical Engineering (ME)
- Civil Engineering (CE)
- Data Science (DS)
- Cyber Security (CS)

This is stored in `auth.users.raw_user_meta_data ->> 'department'` and copied to `public.profiles.department` via Migration `002`.

---

## 3. Dedicated Email Verification Flow

When Supabase Cloud has **Confirm email** enabled, GoTrue does not issue a session upon initial registration (`data.session === null`).

### 3.1 Verification Screen (`tab === 'verify-email'`)
- Immediately upon successful signup where `requiresEmailConfirmation === true`, the animated character login page switches to the `verify-email` tab.
- Displays:
  - Mail illustration with animated bounce.
  - The exact email address registered.
  - Instructions to inspect Inbox and Spam folders.
  - **Resend Confirmation Email Button**: Triggers `supabase.auth.resend({ type: 'signup', email })`.
  - **Cooldown Timer**: 60-second active countdown preventing Supabase rate-limit exhaustion.
  - "Back to Sign In" quick link.

### 3.2 PKCE Callback & Session Exchange
When the student clicks the confirmation link in their email:
1. The link redirects to `http://localhost:3000/?code=<auth-code>` (configured via `emailRedirectTo`).
2. `AppContext.tsx` inspects `window.location.search` during mounting.
3. If `?code=` is detected, it executes:
   ```typescript
   await supabase.auth.exchangeCodeForSession(code);
   window.history.replaceState({}, document.title, window.location.pathname);
   ```
4. `onAuthStateChange('SIGNED_IN')` triggers, fetches the authenticated profile, and opens the Student Dashboard without manual re-login.

---

## 4. Password Sign-In & Login Security

### 4.1 Input Validation & Hygiene
- **Email Trimming**: All inputs are sanitized using `.trim()` prior to dispatching GoTrue calls to prevent trailing space failures.
- **College Email Only**: The login interface explicitly requires the institutional email address. USNs are disallowed for Supabase password authentication.
- **Empty Initialization**: In Live Mode, email and password fields initialize as empty strings (demo credentials only populate in Offline Demo Mode).

### 4.2 Error Handling & User Feedback
`src/lib/supabase/auth.ts` inspects GoTrue errors and returns a typed `AuthErrorDetails` object:
- **HTTP 400 (`email_not_confirmed`)**: Displayed as: *"Please verify your email address before signing in. Check your inbox for the confirmation link."* with an option to open the resend screen.
- **HTTP 400 (`invalid_credentials`)**: Displayed as: *"Invalid email or password. Please verify your credentials."*
- **Secrets Protection**: Passwords, hashes, and auth tokens are never written to `console.log`.

---

## 5. Role Immutability & Administrative Elevation

### 5.1 Protection Against Self-Promotion
PostgreSQL trigger `tr_protect_profile_role` attached to `public.profiles` prevents non-administrators from updating their own role column:
```sql
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS trigger AS $$
BEGIN
    IF OLD.role IS DISTINCT FROM NEW.role THEN
        IF public.current_app_role() <> 'admin' THEN
            RAISE EXCEPTION 'Only administrators can modify user roles.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 5.2 Promoting Users to Privileged Roles
Because public registration cannot create admins or teachers, role promotion must be conducted through authorized administrative channels:

**To create the initial Administrator**:
Execute this query in the Supabase SQL Editor:
```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@college.edu');
```

**To assign Class Teacher or Subject Teacher roles**:
An authorized Admin uses the Administrative User Directory (`src/components/roles/admin/AdminTeacherManagement.tsx`) or executes:
```sql
UPDATE public.profiles
SET role = 'class_teacher'
WHERE id = '<teacher-uuid>';
```

---

## 6. Authentication Reality & Verification Status

> [!WARNING]
> **Active Verification Status**: The frontend registration lockdown, dedicated verification screen, 60s cooldown timer, PKCE callback handler, and error reporting have been fully implemented in source code and pass all TypeScript and build checks.
>
> However, **live end-to-end email delivery depends on Supabase Cloud project configuration**:
> 1. If using the default Supabase built-in SMTP service, emails are rate-limited to 3 per hour and may be flagged by external spam filters.
> 2. The project's **Site URL** and **Redirect URLs** in the Supabase dashboard must match `http://localhost:3000` for the PKCE link exchange to succeed.
> 3. If email confirmation is required and the email has not been confirmed, logging in will consistently return HTTP 400 (`email_not_confirmed`).

