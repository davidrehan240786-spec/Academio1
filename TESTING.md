# Academio — Quality Assurance & Testing Protocols

## 1. Quality Assurance Strategy

Academio enforces a **multi-tiered verification strategy** to ensure data integrity, role security, and user experience resilience across both Live Cloud and Offline Demo modes:

```
┌─────────────────────────────────────────────────────────────┐
│                 ACADEMIO TESTING HIERARCHY                  │
│                                                             │
│   [ Tier 4: Manual UI & User Acceptance Testing (UAT) ]     │
│   [ Tier 3: Database RLS & Security Regression Suite  ]     │
│   [ Tier 2: Vite Production Build & Asset Packaging   ]     │
│   [ Tier 1: TypeScript Strict Typecheck (Compiler)    ]     │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Automated Quality Gates

Before any pull request or code change is accepted, the following two commands must pass with exit code `0`:

### 2.1 Strict TypeScript Typechecking
```bash
node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
```
- Validates all component props, Supabase row mappers, API wrappers, and React context bindings.
- Zero `any` casts in critical auth or data access paths.

### 2.2 Production Vite Build
```bash
npm run build
```
- Validates bundle minification, asset tree shaking, dynamic imports, and CSS processing.

---

## 3. Database Security & RLS Testing Suite

Testing PostgreSQL Row-Level Security requires verifying that queries behave differently depending on the authenticated role:

### 3.1 Test Case 1: Anonymous Access Restrictions
Run in Supabase SQL Editor as role `anon`:
```sql
SET ROLE anon;

-- Test 1: Should SUCCEED (public view is granted to anon)
SELECT id, name, semester, section FROM public.classrooms_public LIMIT 5;

-- Test 2: Should FAIL / Return 0 rows (join_code is protected)
SELECT * FROM public.classrooms;

-- Test 3: Should FAIL / Return 0 rows
SELECT * FROM public.attendance_records;

RESET ROLE;
```

### 3.2 Test Case 2: Student Enrollment Isolation
Verify that students can only read their own attendance records:
```sql
-- Simulate authenticated session for student 'student-uuid-1'
SET LOCAL request.jwt.claim.sub = 'student-uuid-1';
SET ROLE authenticated;

-- Test: Should only return rows where student_id = 'student-uuid-1'
SELECT * FROM public.attendance_records;

RESET ROLE;
```

### 3.3 Test Case 3: Role Immutability Trigger
Verify that non-administrators cannot promote themselves:
```sql
SET LOCAL request.jwt.claim.sub = 'student-uuid-1';
SET ROLE authenticated;

-- Test: Must throw exception: "Only administrators can modify user roles."
UPDATE public.profiles
SET role = 'admin'
WHERE id = 'student-uuid-1';

RESET ROLE;
```

---

## 4. UI & Functional Acceptance Checklist (Manual UAT)

### 4.1 Authentication & Registration
- [ ] **Character Animation**: Hovering around inputs moves eyes; typing in password hides eyes with paws; toggling show password peeks with one paw.
- [ ] **Role Lockdown**: Registration form has no role selection dropdown; successfully registering always creates a student account.
- [ ] **Department Selection**: Dropdown lists 9 engineering departments; selection persists in profile.
- [ ] **Email Verification Screen**: Registering in cloud mode displays the verification screen with registered email and a 60-second cooldown timer on the resend button.
- [ ] **Login Sanitization**: Email is trimmed; entering an unconfirmed email displays an explicit prompt rather than a generic error.

### 4.2 Classroom Coordination & Enrollment
- [ ] **Public View**: Active classrooms display on discovery page without revealing `join_code`.
- [ ] **Join Submission**: Student enters secret code; receives confirmation that request is pending. Submitting invalid code returns friendly error.
- [ ] **Class Teacher Queue**: Class Teacher sees pending join request with student's name and department. Clicking "Approve" enrolls student into the section roster.

### 4.3 Attendance & Academic Assessment
- [ ] **Daily Ledger**: Subject Teacher opens attendance sheet; toggling student present/absent updates aggregate count immediately.
- [ ] **VTU Threshold Badges**: Student with attendance < 75% displays a pulsing red critical badge; 75% – 84.9% displays amber warning; ≥ 85% displays green safe badge.
- [ ] **IA Marks Entry**: Teacher enters test score; values exceeding `max_marks` are rejected by form validation.

---

## 5. Recommended CI/CD Pipeline (GitHub Actions)

Create `.github/workflows/ci.yml`:
```yaml
name: CI Verification

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'
      - run: npm ci
      - run: node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
      - run: npm run build
```

