# Academio — Supabase Integration Guide

## Overview

The Supabase integration layer lives in `src/lib/supabase/`. It connects the existing React frontend (which currently runs on mock data) to the production Supabase Cloud database defined in `supabase/migrations/001_initial_schema.sql`.

## Files Created

| File | Purpose |
|------|---------|
| `src/lib/supabase/client.ts` | Singleton `supabase` client created from env vars |
| `src/lib/supabase/types.ts` | TypeScript types that mirror every table, view, and function in the schema |
| `src/lib/supabase/auth.ts` | `signIn`, `signOut`, `signUp`, `getCurrentUser`, `onAuthStateChange`, `getMyRole` |
| `src/lib/supabase/api.ts` | CRUD helpers for all 10 tables + 2 RPC functions |
| `src/lib/supabase/index.ts` | Barrel export |
| `src/lib/mappers.ts` | Converts DB rows ↔ frontend types in `src/types/academic.ts` |

## Quick Start

### 1. Install the Supabase client

The package has been added to `package.json`. Run:

```bash
bun install       # or npm install / yarn install
```

### 2. Add environment variables

Copy `.env.example` to `.env.local` (never commit this file):

```bash
cp .env.example .env.local
```

Fill in your Supabase project URL and anon key from:
**Supabase Dashboard → Settings → API**

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-public-key>
```

### 3. Apply the migration

In the Supabase SQL Editor, paste and run:
`supabase/migrations/001_initial_schema.sql`

Then promote your first admin:
```sql
UPDATE public.profiles SET role = 'admin' WHERE id = 'YOUR-AUTH-UUID';
```

### 4. Using the integration layer

```typescript
import { signIn, listSubjects, listActiveClassrooms } from './lib/supabase';

// Auth
const { data: user, error } = await signIn(email, password);

// Data
const { data: subjects } = await listSubjects();
const { data: classrooms } = await listActiveClassrooms();
```

## Schema ↔ Frontend Type Mapping

| DB Table | Frontend Type | Mapper |
|----------|--------------|--------|
| `profiles` | `UserAccount` / `Student` | `profileToUserAccount()`, `profileToStudent()` |
| `classrooms` | `ClassSection` | `classroomToClassSection()` |
| `subjects` | `Subject` | `subjectRowToSubject()` |
| `join_requests` | `StudentJoinRequest` | `joinRequestToStudentJoinRequest()` |
| `attendance_records` | `SubjectAttendanceSummary` | `computeAttendanceSummaries()` |
| `ia_marks` | `SubjectIAMarks` | `flattenIAMarks()` |
| `assignment_marks` | — | `flattenAssignmentMarks()` |

## Role Mapping

| DB Role | Frontend `UserRole` |
|---------|---------------------|
| `admin` | `'admin'` |
| `class_teacher` | `'class_teacher'` |
| `subject_teacher` | `'teacher'` |
| `student` | `'student'` |

Use `dbRoleToFrontend()` and `frontendRoleToDb()` from `src/lib/mappers.ts`.

## Security Notes

- **join_code is never exposed** to the client. Students submit join codes via the `request_classroom_join` RPC.
- **Roles are set in the DB only** — not in JWT metadata. Use `getMyRole()` from `auth.ts` to read the authoritative role.
- **Service role key** must never appear in frontend code or `.env.local`.
- All writes are gated by RLS policies; the client library enforces these automatically.

## Schema Gaps vs. Frontend

The existing frontend has rich mock objects with fields that don't exist in the lean DB schema yet:

| Frontend Field | Missing From DB | Recommended Fix |
|---------------|-----------------|-----------------|
| `usn`, `branch`, `phone` | `profiles` table | Add these columns in a future migration |
| `collegeName`, `collegeId` | No `colleges` table | Extend the schema in a future migration |
| `alertsCount`, computed attendance stats | Computed on the fly | Use `computeAttendanceSummaries()` helper |
| `AcademicAlert`, `Announcement`, `CorrectionRequest` | No DB tables | Future migration; currently remains in mock state |
| `SubjectAssessmentConfig`, `AssessmentHistoryRecord` | No DB tables | Future migration |

The app currently shows mock data for these features. Supabase data will be used for auth, classroom management, enrollments, attendance, and marks once real users exist.

## Next Steps (Future Migrations)

1. Add `usn`, `branch`, `phone`, `department` to `profiles`.
2. Create `colleges` table and add `college_id` FK to `profiles` and `classrooms`.
3. Create `announcements`, `correction_requests`, `academic_alerts` tables.
4. Create `subject_assessment_configs` table.
5. Build React hooks (`useClassrooms`, `useEnrollments`, `useAttendance`) that call the API helpers and populate the AppContext.
6. Replace mock data calls in AppContext with Supabase API calls, using the mappers.

