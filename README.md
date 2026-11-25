# Academio — Engineering Academic Hub & Student Intelligence Portal

> **Unified, Role-Gated Academic Management for Engineering Colleges (VTU Compliant)**

[![React 19](https://img.shields.io/badge/React-19.0.0-61dafb.svg?style=flat&logo=react)](https://react.dev)
[![Vite 6](https://img.shields.io/badge/Vite-6.2.0-646CFF.svg?style=flat&logo=vite)](https://vitejs.dev)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-v4-38B2AC.svg?style=flat&logo=tailwind-css)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%2015+-3ECF8E.svg?style=flat&logo=supabase)](https://supabase.com)
[![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8-3178C6.svg?style=flat&logo=typescript)](https://www.typescriptlang.org)

---

## 1. Overview

**Academio** is a role-based academic portal designed for engineering colleges. Tailored to the academic regulations of state technical universities (such as Visvesvaraya Technological University - VTU), Academio eliminates attendance shortages, streamlines continuous internal evaluations (CIE / IA), automates section enrollments via secure join codes, and provides early academic intervention warnings.

The application features a **hybrid operational architecture**:
1. **Live Cloud Mode**: Powered by Supabase PostgreSQL 15+, Row-Level Security (RLS), GoTrue Auth with PKCE verification, and server-side stored procedures.
2. **Offline Demo Sandbox**: Zero-dependency, in-memory mock environment seeded with realistic college datasets for instant demonstration and development.

---

## 2. Key Features by Role

### 🏛️ Administrator
- **Institutional Governance**: College profile configuration, departmental metrics, and academic regulation limits.
- **User Directory & Provisioning**: View verified profiles across departments, invite faculty/students, promote faculty to Class Teacher or Subject Teacher roles via Edge Function `admin-provision-user`.
- **Audit Logging**: Real-time audit trail of grade changes, classroom creation, and role modifications (`public.audit_logs`).
- **Institutional KPIs**: College-wide attendance health, high-risk student alerts, and faculty allocations.
- **System Config & Announcements**: Manage institutional attendance/IA threshold policies and broadcast campus-wide notices.

### 📋 Class Teacher (Section Coordinator)
- **Section Stewardship**: Dedicated dashboard for an assigned classroom section (e.g. 5th Sem CSE - Sec A).
- **Join Requests Queue**: Review and approve/reject student join requests initiated with the classroom's join code.
- **Cohort Academic Health**: Monitor aggregate attendance, IA performance, and coursework submissions across enrolled subjects.
- **Discrepancy Resolution**: Review, approve, or reject student-submitted attendance and marks correction requests.
- **Student Profile Management**: Safely update student contact phone and display name via `coordinator_update_student_profile`.
- **Coursework Management**: Publish assignment notices with file attachments and track submission completion.

### 👩‍🏫 Subject Teacher (Course Instructor)
- **Period Attendance Ledger**: Fast daily attendance recording with single-click present/absent toggling.
- **Continuous Internal Evaluation (IA)**: Enter test marks (`IA-1`, `IA-2`, `IA-3`, `Lab Test`) with automatic validation against maximum scores.
- **Persistent Assignments & Grading**: Publish coursework assignments with instructions, due dates, max marks, and attachments (`public.assignments`). Grade student submissions and record feedback.
- **Course Analytics**: Class average analysis, highest scores, and pass percentages.

### 🎓 Student
- **Attendance Intelligence**: Real-time attendance percentage per subject with visual indicator badges:
  - 🟢 **Safe Zone (≥ 85%)**
  - 🟡 **Warning Zone (75% – 84.9%)**
  - 🔴 **Critical Shortage (< 75%)**
- **CIE / IA Scorecards**: Transparent breakdown of internal assessment marks, class averages, and grading tiers.
- **Coursework & Submissions Portal**: View upcoming assignments, download assignment brief attachments, upload solution files (PDF / ZIP) to Supabase Storage, and view teacher grading.
- **In-App Notifications**: Receive persistent academic shortage alerts, deadline warnings, and circular notifications with read tracking.
- **Self-Service Section Join**: Enter a secret classroom code to submit an enrollment request to your Class Teacher.
- **Discrepancy Submission**: Submit formal correction requests for attendance or marks with supporting justification.

---

## 3. Technology Stack

- **Frontend Framework**: React 19 (Hooks, Context API, Suspense)
- **Build & Bundler**: Vite 6 (Fast Refresh, ES modules)
- **Styling & Design System**: Tailwind CSS v4 (`@tailwindcss/vite`), Radix UI Primitives, Lucide Icons
- **Animation & Motion**: Motion (`framer-motion`) and GSAP for interactive animated SVG character login experience
- **Backend-as-a-Service**: Supabase Cloud
  - **Database**: PostgreSQL 15+ with Row-Level Security (RLS)
  - **Authentication**: Supabase GoTrue with PKCE auth code exchange and email verification
  - **Data Access**: PostgREST auto-generated RESTful API
  - **Security Procedures**: Custom PL/pgSQL stored procedures (`request_classroom_join`, `respond_to_join_request`)

---

## 4. Repository Structure

```
Academio/
├── public/                     # Static assets (favicons, icons)
├── src/
│   ├── main.tsx                # Application entry point
│   ├── App.tsx                 # Mode selector & layout dispatcher
│   ├── index.css               # Tailwind CSS v4 directives & theme tokens
│   ├── context/
│   │   └── AppContext.tsx      # Central reactive store & Supabase coordinator
│   ├── data/
│   │   └── mockData.ts         # Offline demo seed data
│   ├── types/
│   │   └── academic.ts         # TypeScript domain models
│   ├── lib/
│   │   ├── utils.ts            # Class merging utility (clsx + tailwind-merge)
│   │   ├── mappers.ts          # Postgres Row ↔ Frontend Model converters
│   │   └── supabase/
│   │       ├── client.ts       # Supabase client singleton
│   │       ├── types.ts        # Database schema definitions
│   │       ├── auth.ts         # GoTrue auth wrappers
│   │       ├── api.ts          # PostgREST and RPC helpers
│   │       └── index.ts        # Barrel export
│   └── components/
│       ├── Dashboard.tsx       # Role-based dashboard dispatcher
│       ├── layout/
│       │   └── AppLayout.tsx   # Global shell (navbar, search, notifications)
│       ├── ui/
│       │   ├── animated-characters-login-page.tsx # Animated SVG login & verification
│       │   └── ...             # Radix UI and shadcn-compatible primitives
│       └── roles/
│           ├── admin/          # Admin management views
│           ├── classteacher/   # Class Teacher coordination views
│           ├── teacher/        # Subject Teacher attendance & IA views
│           └── student/        # Student self-service views
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql
│       ├── 002_add_department_to_profiles.sql
│       └── 003_fix_classrooms_and_profile_permissions.sql
├── package.json                # Project dependencies and npm scripts
├── tsconfig.json               # TypeScript compiler configuration
└── vite.config.ts              # Vite bundler configuration
```

---

## 5. Getting Started

### Prerequisites
- **Node.js**: Version 20.x or higher
- **Package Manager**: `npm` or `bun`
- **Supabase Account**: (Optional, for Live Cloud Mode)

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment Variables
Copy the template file to `.env.local`:
```bash
cp .env.example .env.local
```

For **Live Cloud Mode**, configure your project credentials from your Supabase Dashboard:
```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-public-key>
```
*(Leave empty or omit to run in Offline Demo Sandbox mode).*

### Step 3: Run Database Migrations (Cloud Mode)
If using Supabase, execute the sequential SQL migration files (`001` through `016`) in the **Supabase SQL Editor** (see [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete migration matrix and detailed instructions).

To promote your initial administrative account:
```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = '<YOUR-SUPABASE-AUTH-UUID>';
```

### Step 4: Launch Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 6. Project Documentation Index

For in-depth architectural and operational guides, consult the full documentation suite:

| Document | Description |
| :--- | :--- |
| [**DEPLOYMENT.md**](./DEPLOYMENT.md) | **Production deployment runbook, migrations 001–016, hosting & disaster recovery** |
| [**PRD.md**](./PRD.md) | Product Requirements Document & VTU regulations |
| [**DESIGN.md**](./DESIGN.md) | UI/UX design system, color tokens, and motion guidelines |
| [**ARCHITECTURE.md**](./ARCHITECTURE.md) | Technical architecture, data flow, and security model |
| [**DATABASE.md**](./DATABASE.md) | Postgres schema, tables, triggers, RLS, and ERD |
| [**API.md**](./API.md) | Client API wrappers and RPC service contracts |
| [**AGENTS.md**](./AGENTS.md) | Operational guidelines and constraints for AI agents |
| [**PLAN.md**](./PLAN.md) | Phased development roadmap and milestones |
| [**SETUP.md**](./SETUP.md) | Complete local development and cloud configuration guide |
| [**FEATURES.md**](./FEATURES.md) | Feature matrix: Implemented vs Partial vs Planned |
| [**AUTH.md**](./AUTH.md) | Authentication, role immutability, and email verification |
| [**MCP.md**](./MCP.md) | Model Context Protocol specifications and agent tooling |
| [**INTEGRATIONS.md**](./INTEGRATIONS.md) | External integrations (Supabase, VTU, Future LMS) |
| [**TESTING.md**](./TESTING.md) | Test strategies, RLS test suite, and QA checklist |
| [**DEBUGGING.md**](./DEBUGGING.md) | Diagnostic guide for common auth and database errors |
