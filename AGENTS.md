# Academio — AI Agent Development Guidelines & Rules

## 1. Scope & Purpose

This document defines the **operational boundaries, security mandates, and architectural standards** for autonomous AI coding agents (such as Google Antigravity, Claude Code, and cursor agents) modifying or contributing to the **Academio** codebase.

All agents operating within this repository must strictly adhere to these rules without exception.

---

## 2. Core Security & Authentication Directives

### 2.1 Zero Client-Side Privilege Escalation
- **Rule**: Public registration must ALWAYS create a user with the `student` role.
- **Enforcement**:
  - The client registration form must NEVER expose role selectors (`admin`, `class_teacher`, `teacher`).
  - The client must never pass role fields in signup requests.
  - Even if role metadata is maliciously submitted in client requests, the database trigger `handle_new_auth_user()` strictly hardcodes `'student'`.
  - Do not implement client-side administrative promotion. Privileged roles (`admin`, `class_teacher`, `subject_teacher`) can only be assigned by an existing verified Admin or directly via the database console.

### 2.2 Row-Level Security (RLS) Immutability
- **Rule**: Never disable RLS on any public PostgreSQL table (`ALTER TABLE ... DISABLE ROW LEVEL SECURITY` is strictly prohibited).
- **Enforcement**:
  - Every new table created in future migrations MUST have `ALTER TABLE public.<table_name> ENABLE ROW LEVEL SECURITY;`.
  - Do not weaken RLS policies to bypass permission errors. Investigate schema usage grants (`GRANT USAGE ON SCHEMA public TO anon, authenticated;`) or helper function permissions instead.

### 2.3 Protection of Secrets & API Keys
- **Rule**: The Supabase Service Role Key (`SUPABASE_SERVICE_ROLE_KEY`) must NEVER be used in client frontend code, imported into Vite bundles, or stored in `.env.local`.
- **Enforcement**:
  - The client must strictly use `VITE_SUPABASE_ANON_KEY`.
  - Never log passwords, auth codes, refresh tokens, or user session tokens to the browser console or server logs.
  - Ensure all email fields are sanitized (`email.trim()`) before dispatching auth calls.

### 2.4 Join Code Confidentiality
- **Rule**: The secret `join_code` in `public.classrooms` must never be exposed via public views or general API endpoints.
- **Enforcement**:
  - Students must only join classes through the `request_classroom_join(code text)` RPC.
  - Public classroom listings must query the sanitized `classrooms_public` view which omits `join_code`.

---

## 3. Database Migration Protocols

### 3.1 Immutability of Existing Migrations
- **Rule**: Existing migration files (`001_initial_schema.sql`, `002_add_department_to_profiles.sql`, `003_fix_classrooms_and_profile_permissions.sql`) are immutable. They reflect already-deployed database states.
- **Enforcement**:
  - Never edit or rewrite previously applied migration files.
  - All new database tables, columns, indexes, or RLS adjustments must be packaged in a new sequential migration file (e.g., `004_<descriptive_name>.sql`).

### 3.2 Migration Writing Standards
- Every migration must be wrapped in a transaction block:
  ```sql
  BEGIN;
  -- Operations here
  COMMIT;
  ```
- Use defensive DDL: `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`.
- All `SECURITY DEFINER` functions MUST include `SET search_path = ''` to prevent search path hijacking.
- Revoke execution from `PUBLIC` on sensitive trigger functions (`REVOKE ALL ON FUNCTION ... FROM PUBLIC;`).

---

## 4. Architecture & State Management Rules

### 4.1 Strict Dual-Mode Separation
- **Rule**: Never mix live cloud authenticated state with offline mock demo state.
- **Enforcement**:
  - When Supabase is configured (`isSupabaseConfigured === true`), the user's role MUST be derived from `public.profiles.role`.
  - Never fall back to demo personas (e.g. "Prof. Ananya Sharma") in live cloud mode. If a profile fails to load, display an explicit error state (`profileError`) rather than routing to a demo dashboard.
  - Offline demo mode must remain fully operational when Supabase environment variables are missing.

### 4.2 Data Mapping Standards
- Database tables use snake_case (`display_name`, `created_at`, `classroom_id`).
- Frontend TypeScript types use camelCase (`displayName`, `createdAt`, `classroomId`).
- All conversions must pass through `src/lib/mappers.ts`. Never perform ad-hoc in-component object mutations.

---

## 5. Testing & Verification Mandates

Before completing any task or claiming work is done, agents must execute and pass the following quality gates:

1. **TypeScript Typecheck**:
   ```bash
   node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
   ```
   Must return code 0 with zero type errors.

2. **Production Build**:
   ```bash
   npm run build
   ```
   Must complete bundle generation without warnings or chunking failures.

3. **Integrity & Honesty**:
   - If an integration step requires manual user action (e.g. running SQL in Supabase Dashboard, configuring Redirect URLs in Supabase Auth Settings), explicitly inform the user.
   - Never falsely claim an external cloud integration is verified without verifiable runtime execution.

