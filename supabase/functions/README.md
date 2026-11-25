# Supabase Edge Functions — Academio

This directory contains server-side Supabase Edge Functions for secure administrative actions that require the Supabase Service Role Key (`SUPABASE_SERVICE_ROLE_KEY`).

In accordance with institutional security mandates, **the service-role key is never exposed to or stored within the client application bundle**. It executes exclusively in this secure server-side environment.

---

## 1. Available Functions

### `admin-provision-user`
- **Purpose**: Allows authorized, active Administrators to provision and invite new users (`admin`, `class_teacher`, `subject_teacher`, `student`) via Supabase Auth without exposing service-role keys.
- **Security & Reliability Gates**:
  1. **Strict Fail-Closed CORS**:
     - Reads `ALLOWED_ORIGIN` or comma-separated `ALLOWED_ORIGINS` from environment secrets.
     - Emits `Access-Control-Allow-Origin` **only** when the request `Origin` exactly matches the configured allowlist.
     - Never falls back to wildcard (`*`) or unverified request-origin reflection.
     - If the allowlist is missing or an unapproved origin attempts a request, the function strictly omits `Access-Control-Allow-Origin` and rejects browser preflight (`OPTIONS`) and cross-origin calls with `403 Forbidden`.
  2. **Caller Identity & RBAC**: Validates caller's session JWT in `Authorization` header via `auth.getUser()`, and verifies caller has `role = 'admin'` and `status = 'active'` in `public.profiles`. Suspended or non-admin callers receive `403 Forbidden`.
  3. **Environment Configuration Assertion**: Strictly asserts presence of `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`, returning HTTP 500 with descriptive missing variable names if misconfigured.
  4. **Input Format Verification**: Validates email format, name length (2–100), permitted role whitelist, and phone length (7–20).
  5. **USN/Identifier Format & Uniqueness**: Validates identifier against `/^[0-9A-Z]{3,25}$/` (matching PostgreSQL `check_profiles_usn` constraint from Migration 004) and checks against `public.profiles` for uniqueness.
  6. **Single Class Teacher Enforcement**:
     - Validates classroom UUID and verifies classroom exists in `public.classrooms` *before* creating any Auth user.
     - Checks `public.class_teacher_assignments` and returns HTTP `409 Conflict` if the classroom already has an assigned coordinator.
     - Performs a pre-insert check to prevent concurrent duplicate assignments without silently deleting existing teachers.
  7. **Auth Provisioning with Orphan Protection**:
     - Creates Auth user via direct password (`auth.admin.createUser`) or email invitation (`auth.admin.inviteUserByEmail`, with fallback to `generateLink`).
     - If both email invitation and `generateLink` fail, safely rolls back any unconfirmed Auth user created during that current attempt (< 60s age, unconfirmed, no profile). Never deletes existing accounts.
  8. **Fatal Profile Sync with Rollback**: Syncs the `public.profiles` record with assigned role, department, and phone. If this database step fails, the function immediately executes a compensating deletion of the Auth user (`auth.admin.deleteUser`) to prevent orphaned Auth accounts.
  9. **Fatal Classroom Assignment with Rollback**: If assigning a `class_teacher` to a classroom fails, the function immediately removes the created profile and rolls back the Auth user.
  10. **Audit Trail**: On successful provisioning, records an administrative audit event in `public.audit_logs`.

---

## 2. Deployment Instructions

### Prerequisites
1. Install Supabase CLI:
   ```bash
   npm install -g supabase
   ```
2. Login to your Supabase account:
   ```bash
   supabase login
   ```
3. Link your project:
   ```bash
   supabase link --project-ref <your-project-ref>
   ```

### 1. Configure CORS Secrets (Mandatory for Web Access)
Because CORS is strictly fail-closed, you must configure the approved frontend origin(s) in your Supabase project secrets:

```bash
# For a single production origin
supabase secrets set ALLOWED_ORIGIN="https://academio.edu"

# Or for multiple origins (e.g. production, staging, local dev)
supabase secrets set ALLOWED_ORIGINS="http://localhost:5173,https://staging.academio.edu,https://academio.edu"
```

### 2. Deploying the Edge Function
Run the following command to deploy `admin-provision-user`:

```bash
supabase functions deploy admin-provision-user --no-verify-jwt
```
*(Note: JWT verification is handled directly within the function code via `auth.getUser()` and profile role verification).*

### 3. Environment Secrets
The function automatically utilizes Supabase's default environment variables:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ALLOWED_ORIGIN` (or `ALLOWED_ORIGINS`): Configured allowlist for CORS origin verification.
