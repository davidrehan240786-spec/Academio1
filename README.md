# Academio — College Academic Assistant & Student Intelligence Portal

**Unified, Role-Gated Academic Management & Regulatory Intelligence Platform for Colleges and Higher-Education Institutions**

[![Live Portal](https://img.shields.io/badge/Live%20Portal-academio--web.vercel.app-0F172A?style=flat-square&logo=vercel)](https://academio-web.vercel.app/)
[![React](https://img.shields.io/badge/React-19-2563EB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-1D4ED8?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-0EA5E9?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%2015%2B-16A34A?style=flat-square&logo=supabase)](https://supabase.com/)
[![Audit Tests](https://img.shields.io/badge/Audit%20Tests-652%20Passed%20(100%25)-15803D?style=flat-square)](#testing--quality-assurance)

---

## Academic Mini Project Details

Developed as a **5th Semester B.E. Mini Project** in partial fulfillment of the requirements for the degree of **Bachelor of Engineering in Computer Science and Engineering** under **Visvesvaraya Technological University (VTU), Belagavi** during the academic year **2026–2027**.

* **Institution:** Jain College of Engineering and Technology (JCET), Sai Nagar, Hubballi – 580 031
* **Department:** Department of Computer Science and Engineering
* **Project Title:** Academio — A College Academic Assistant
* **Project Guide:** **Prof. Megha S**, Assistant Professor, Dept. of CSE, JCET Hubballi
* **Project Co-Examiner:** **Prof. Trupti**, Dept. of CSE, JCET Hubballi
* **Mini Project Coordinator:** **Prof. Shilpa B. Hosagoudra**, Dept. of CSE, JCET Hubballi
* **Head of Department:** **Dr. Maheshkumar Patil**, HOD, Dept. of CSE, JCET Hubballi
* **Live Deployment:** [https://academio-web.vercel.app/](https://academio-web.vercel.app/)

### Project Team Members

| Sl. No. | USN | Student Name | Program & Semester |
| :---: | :--- | :--- | :--- |
| 1 | `2JH24CS008` | **Afifa Naaz Susiwale** | B.E. CSE — 5th Semester |
| 2 | `2JH24CS020` | **Anirudda Puttur** | B.E. CSE — 5th Semester |
| 3 | `2JH24CS091` | **Mubeen A Navalgund** | B.E. CSE — 5th Semester |
| 4 | `2JH24CS129` | **Rehan M Ansari** | B.E. CSE — 5th Semester |

---

## Overview

**Academio** is a role-based academic management and student intelligence platform designed for colleges and higher-education institutions. It brings attendance monitoring, Continuous Internal Evaluation (CIE / IA), coursework submissions, weekly timetables, early shortage alerts, and official academic reports into one connected system—replacing fragmented paper registers and disconnected spreadsheets.



## Key Features by Role

### Institutional Administrator
* **White-Label Institution Profile:** Configure college name, short code, university affiliation, program labels, logo, contact channels, and active departments without touching code.
* **User Directory & Bulk Onboarding:** Browse user accounts across departments, import students and faculty in bulk via Excel (`.xlsx` / `.xls`), generate temporary credentials, and provision faculty roles through the `admin-provision-user` Edge Function.
* **Cohort Lifecycle & Timetables:** Run semester cohort promotions, academic year rollovers, faculty workload reviews, and conflict-checked Monday–Saturday (Periods 1–7) timetables.
* **Immutable Audit Trail:** Inspect and export append-only system and governance event logs (`public.audit_logs`) to CSV.

### Class Teacher (Section Coordinator)
* **Section Stewardship:** Manage an assigned classroom section, monitor section-wide attendance health, and track shortage watchlists[cite: 10].
* **Student Join Requests:** Review, approve, or reject student join requests submitted via classroom join codes[cite: 10].
* **Scoped Faculty & Student Updates:** Manage section subject assignments and update student display names and contact numbers via `coordinator_update_student_profile`[cite: 10].
* **Regulatory & Roster Exports:** Export consolidated attendance registers in Excel/CSV and printable PDF formats[cite: 10].

### Subject Teacher (Course Instructor)
* **Period-Wise Attendance Ledger:** Log daily period attendance (`public.attendance_sessions`, Migration `045`) with fast present/absent toggling and duplicate-entry prevention[cite: 10].
* **Continuous Internal Evaluation (CIE / IA):** Configure per-classroom assessment rules, record test/lab/coursework scores while preserving genuine `0` vs. ungraded states, and detect sharp score drops[cite: 10].
* **Assignments & Grading:** Publish assignment briefs with attachments in private storage, collect submissions, grade work, and add feedback[cite: 10].
* **Discrepancy Adjudication:** Review student attendance correction tickets and synchronize attendance records upon approval[cite: 10].

### Student
* **Attendance & Eligibility Tracking:** View subject-wise attendance percentages with clear status bands[cite: 10]:
  * **Safe Zone (`≥ 85%`)** — Regular eligibility[cite: 10]
  * **Warning Zone (`75% – 84.9%`)** — Condonation / early attention band[cite: 10]
  * **Critical / Shortage (`< 75%` / `< 65%`)** — Early-warning alerts for timely action[cite: 10]
* **CIE Scorecards & Report Card:** Inspect internal assessment scores, class averages, and printable term academic report cards[cite: 10].
* **Assignments & Timetables:** Check weekly schedules, download assignment instructions, upload submissions (PDF / ZIP), and track grades[cite: 10].
* **Join Requests :** Join a classroom section using a join code [cite: 10].

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8 (`strict` mode), Vite 6 |
| **Styling & UI** | Tailwind CSS v4 (`@tailwindcss/vite`), Radix UI Primitives, `@tabler/icons-react`, `auto-skeleton-react` |
| **Motion & Spreadsheets** | Motion (Framer Motion), GSAP (interactive login characters), SheetJS (`xlsx`) |
| **Backend & Database** | Supabase Cloud, PostgreSQL 15+, Row-Level Security (RLS) |
| **Auth & Storage** | GoTrue Auth (PKCE, password recovery, first-login password change), PostgREST, Deno Edge Functions, private Supabase Storage |
| **Hosting & PWA** | Vercel Edge CDN & PWA Service Worker |[cite: 10]

---

## Repository Structure

```text
Academio/
├── public/                             # Static assets, manifest, and service worker
├── scripts/
│   └── run-audit-tests.mjs             # Automated regression & audit test suite
├── src/
│   ├── main.tsx                        # Application entry point
│   ├── App.tsx                         # Auth flow, mode handling & layout entry
│   ├── index.css                       # Tailwind v4 tokens, form states & print styles
│   ├── context/
│   │   └── AppContext.tsx              # Central state store & Supabase coordinator
│   ├── data/
│   │   └── mockData.ts                 # Offline demo seed data
│   ├── types/
│   │   └── academic.ts                 # Domain TypeScript types
│   ├── lib/
│   │   ├── attendance-intelligence.ts  # Threshold & shortage calculations
│   │   ├── performance-ledger.ts       # Consolidated CIE & shortage reports
│   │   ├── institution.ts              # White-label institution configuration helpers
│   │   ├── mappers.ts                  # Database <-> frontend model converters
│   │   ├── utils.ts                    # Class name utilities
│   │   └── supabase/
│   │       ├── client.ts               # Supabase client initialization
│   │       ├── types.ts                # Database row & RPC types
│   │       ├── auth.ts                 # Auth helpers
│   │       ├── api.ts                  # Data & RPC helpers
│   │       └── index.ts                # Barrel exports
│   └── components/
│       ├── Dashboard.tsx               # Role-based workspace router
│       ├── layout/
│       │   └── AppLayout.tsx           # Navigation shell & notifications
│       ├── ui/
│       │   ├── animated-characters-login-page.tsx
│       │   └── ...                     # Reusable UI primitives
│       └── roles/
│           ├── admin/                  # Admin views
│           ├── classteacher/           # Class Teacher views
│           ├── teacher/                # Subject Teacher views
│           └── student/                # Student views
├── supabase/
│   ├── functions/
│   │   └── admin-provision-user/       # Edge Function for faculty account provisioning
│   └── migrations/
│       ├── 001_initial_schema.sql      # Initial schema & RLS setup
│       ├── ...                         # Incremental schema & policy migrations
│       └── 046_institution_profile_config.sql
├── package.json
├── tsconfig.json
└── vite.config.ts
```[cite: 10]

---

## Getting Started

### Prerequisites
- **Node.js:** v20.x or v22.x LTS
- **Package Manager:** `npm` v10.x+
- **Supabase Account:** Optional (required for Live Cloud Mode; omit values to run in Offline Demo Sandbox mode)

### 1. Install Dependencies
```bash
git clone https://github.com/davidrehan240786-spec/Academio1.git
cd Academio1
npm install
```