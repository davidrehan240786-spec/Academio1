# Academio — Architecture & Technical Design

## 1. High-Level System Architecture

Academio is structured as a **modern Single-Page Application (SPA) with a decoupled Backend-as-a-Service (BaaS) architecture**:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             CLIENT LAYER (BROWSER)                          │
│                                                                             │
│  React 19 + Vite 6 + Tailwind CSS v4 + Framer Motion / Motion + Lucide     │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                              App.tsx                                  │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐  │  │
│  │  │                   AppContextProvider (State Engine)             │  │  │
│  │  │  • Auth State (Supabase GoTrue / Demo Sessions)                 │  │  │
│  │  │  • Active Role Selection ('admin'|'class_teacher'|'teacher'|'student')│
│  │  │  • Academic Entities (Classrooms, Subjects, Marks, Attendance) │  │  │
│  │  │  • In-Memory Sync & Mapper Hydration (src/lib/mappers.ts)       │  │  │
│  │  └─────────────────────────────────────────────────────────────────┘  │  │
│  │                                 │                                     │  │
│  │                 ┌───────────────┴───────────────┐                     │  │
│  │                 ▼                               ▼                     │  │
│  │     Animated Login Shell                 AppLayout Shell              │  │
│  │  (Eye tracking, OTP/Verify)      (Nav, Search, Toast, Notifications)  │  │
│  │                                                 │                     │  │
│  │                 ┌──────────────┬────────────────┼─────────────┐       │  │
│  │                 ▼              ▼                ▼             ▼       │  │
│  │            AdminViews   ClassTeacherViews  TeacherViews  StudentViews │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTPS / WSS
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SUPABASE CLOUD BACKEND (PaaS)                       │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                   Supabase Auth Service (GoTrue)                      │  │
│  │  • PKCE Code Exchange & Session JWT Tokens                            │  │
│  │  • Secure Email Verification & Password Hashing                       │  │
│  └───────────────────────────────────┬───────────────────────────────────┘  │
│                                      │ Trigger: on_auth_user_created        │
│                                      ▼                                      │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                      PostgreSQL 15+ Database Engine                   │  │
│  │  • Row-Level Security (RLS) Policies on all public tables             │  │
│  │  • Triggers: handle_new_auth_user, protect_profile_role              │  │
│  │  • Secure RPC Functions: request_classroom_join, respond_to_join_req  │  │
│  │  • Tables: profiles, classrooms, subjects, enrollments, attendance, ia│  │
│  │  • Sanitized Views: classrooms_public (hides join_code)               │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Dual-Mode Operational Strategy

Academio implements a deliberate **dual-mode runtime pattern** to allow rapid evaluation in network-isolated environments and zero-friction development while providing enterprise-grade security when connected to cloud infrastructure:

### 2.1 Live Cloud Mode (`isSupabaseConfigured === true`)
- **Activation**: Triggered automatically when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are populated in `.env.local`.
- **Identity & Auth**: Managed by Supabase GoTrue. Sessions are stored in browser localStorage under Supabase's managed key.
- **Role Authority**: Strictly derived from `public.profiles.role` via `fetchProfile(user.id)` and `getMyRole()`. The frontend never allows client-side role toggling or demo overrides in live mode.
- **Data Persistence**: Classrooms, enrollments, subjects, attendance records, IA marks, audit logs, correction requests, academic config, announcements, notifications, assignments, submissions, and storage attachments are queried and mutated against PostgreSQL and Supabase Storage via PostgREST, Storage API, and RPC functions.

### 2.2 Offline Demo Mode (`isSupabaseConfigured === false`)
- **Activation**: Triggered when environment variables are omitted, blank, or placeholder strings.
- **Identity & Auth**: Handled in-memory by `AppContext`. Pre-populated demo user accounts allow one-click role switching between:
  - Admin (`Dr. Rajesh Kumar`)
  - Class Teacher (`Prof. Ananya Sharma`)
  - Subject Teacher (`Dr. Suresh Verma`)
  - Student (`Rahul Sharma`)
- **Data Persistence**: In-memory React state seeded from `src/data/mockData.ts`. Full CRUD is simulated in state during the session without persisting to disk.

---

## 3. Component Hierarchy & Module Boundaries

```
src/
├── main.tsx                         # React 19 root bootstrap & CSS loading
├── App.tsx                          # Core router & auth mode discriminator
├── index.css                        # Tailwind v4 styles, theme variables, animations
├── context/
│   └── AppContext.tsx               # Central application state, API orchestration, auth
├── data/
│   └── mockData.ts                  # Deterministic offline seed entities
├── lib/
│   ├── utils.ts                     # cn() class merge helper (clsx + tailwind-merge)
│   ├── mappers.ts                   # Two-way DB row ↔ Frontend type transformation
│   └── supabase/
│       ├── client.ts                # Supabase JS singleton client initialization
│       ├── types.ts                 # Database schema TypeScript interface definitions
│       ├── auth.ts                  # GoTrue authentication wrappers and error parsing
│       ├── api.ts                   # Data access functions and RPC caller wrappers
│       └── index.ts                 # Barrel export
├── types/
│   └── academic.ts                  # Domain models (Student, ClassTeacher, Alert, etc.)
└── components/
    ├── Hero.tsx                     # Landing presentation
    ├── Dashboard.tsx                # Role route dispatcher
    ├── layout/
    │   └── AppLayout.tsx            # Navigation bar, search, role indicator, toast stack
    ├── ui/
    │   ├── animated-characters-login-page.tsx # SVG motion auth screen
    │   ├── button.tsx, card.tsx, input.tsx, select.tsx, badge.tsx # Radix primitives
    │   └── modern-timeline.tsx, file-upload.tsx # Rich UI widgets
    └── roles/
        ├── admin/
        │   ├── AdminViews.tsx               # Administrative portal tabs
        │   ├── AdminStudentManagement.tsx   # Student directory & status controls
        │   └── AdminTeacherManagement.tsx   # Faculty directory & class assignments
        ├── classteacher/
        │   └── ClassTeacherViews.tsx        # Section roster, join requests, IA oversight
        ├── teacher/
        │   └── TeacherViews.tsx             # Daily attendance ledger, marks entry, assignments
        └── student/
            └── StudentViews.tsx             # Self-service attendance, marks, join section
```

---

## 4. State Management & Data Flow

`AppContext.tsx` acts as the primary state orchestrator. It manages:

1. **Authentication State**:
   - `currentUser: AuthUser | null` (holds `id`, `email`, and `profile`)
   - `isAuthLoading: boolean` (prevents screen flashes during session validation)
   - `profileError: string | null` (captures RLS or loading failures explicitly)
2. **Entity State Collections**:
   - `colleges`, `departments`, `classes`, `subjects`
   - `classTeachers`, `subjectTeachers`, `students`
   - `alerts`, `assignments`, `correctionRequests`, `announcements`, `auditLogs`
   - `studentJoinRequests`, `subjectAssessmentConfigs`, `assessmentHistory`
3. **Data Hydration Pipeline**:
   - When a user logs in, `fetchProfile()` reads `public.profiles`.
   - `refreshData()` runs, fetching active classrooms (`listActiveClassrooms`), subjects (`listSubjects`), and profiles (`listProfiles`).
   - Mappers in `src/lib/mappers.ts` transform Postgres rows into rich frontend domain objects, which are then set into React state.

---

## 5. Security & Isolation Architecture

### 5.1 Defense-in-Depth Model
```
┌────────────────────────────────────────────────────────┐
│ 1. Frontend UI Gating                                  │
│    • Component rendering restricted to currentRole     │
│    • Role switching locked when live session exists    │
└───────────────────────────┬────────────────────────────┘
                            │
┌───────────────────────────▼────────────────────────────┐
│ 2. Network / Transport                                 │
│    • TLS 1.3 encryption on all Supabase endpoints      │
│    • PKCE auth code exchange for redirect security     │
└───────────────────────────┬────────────────────────────┘
                            │
┌───────────────────────────▼────────────────────────────┐
│ 3. PostgREST & Database API                            │
│    • Anon role revoked from raw sensitive tables       │
│    • Sanitized views (`classrooms_public`) hide secrets│
└───────────────────────────┬────────────────────────────┘
                            │
┌───────────────────────────▼────────────────────────────┐
│ 4. PostgreSQL Engine Level (RLS & Triggers)            │
│    • Row-Level Security checks `auth.uid()` on every op│
│    • Triggers enforce `role = 'student'` on signup     │
│    • `protect_profile_role` prevents self-promotion    │
└────────────────────────────────────────────────────────┘
```

### 5.2 Key Security Invariants
- **No Service Key on Client**: Frontend strictly utilizes `VITE_SUPABASE_ANON_KEY`. Administrative privileges are granted via database RLS checks against `profiles.role`.
- **Join Code Confidentiality**: `join_code` is stored exclusively in `public.classrooms` and never exposed via public views or client queries. Students can only validate a code by passing it to the server-side RPC `request_classroom_join()`.
- **Database Search Path Protection**: All `SECURITY DEFINER` functions explicitly declare `SET search_path = ''` to prevent malicious schema injection.

