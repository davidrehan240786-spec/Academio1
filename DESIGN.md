# Academio — UI/UX Design System Specification

## 1. Design Philosophy & Aesthetic Identity

Academio adheres to a **modern, high-clarity institutional SaaS design philosophy**. It balances collegiate professionalism with micro-delight interactions. Rather than appearing as a rigid, obsolete legacy enterprise ERP, Academio uses modern spacing, fluid typography, subtle glassmorphism, contextual status badges, and interactive SVG motion illustrations.

### Core Design Principles
1. **Academic Clarity First**: Dense academic data (attendance percentages, marks tables, USN rosters) must remain legible, scannable, and actionable at a glance.
2. **Context-Sensitive Hierarchy**: Critical academic warnings (attendance < 75%, IA decline) dominate the visual hierarchy using high-contrast alerts and warning banners.
3. **Micro-Delight with Purpose**: Motion and character animations are purposefully placed at friction points (e.g., authentication, error recovery) to reduce cognitive fatigue while keeping operational dashboards distraction-free.
4. **Adaptive Role Views**: The shell adapts immediately upon login to the authenticated user's privileges, rendering specific toolbars, badge colors, and navigation actions per role.

---

## 2. Color System & Design Tokens

Academio uses Tailwind CSS v4 CSS variables with semantic abstractions:

### 2.1 Primary Brand Colors
- **Brand Navy / Primary**: `rgb(30, 58, 138)` (`#1e3a8a` / `blue-900`) — Institutional trust, anchor headers, primary CTAs.
- **Brand Indigo / Accent**: `rgb(79, 70, 229)` (`#4f46e5` / `indigo-600`) — Interactive buttons, focus rings, active tab indicators.
- **Brand Teal / Secondary**: `rgb(13, 148, 136)` (`#0d9488` / `teal-600`) — Positive attendance indicators, success confirmations.

### 2.2 Semantic Role Colors
Each role has a unique badge and accent tone to eliminate navigational ambiguity:

| Role | Badge Background | Badge Text | Semantic Intent |
| :--- | :--- | :--- | :--- |
| **Administrator** | `bg-purple-100` (`#f3e8ff`) | `text-purple-800` (`#6b21a8`) | High privilege, institutional governance |
| **Class Teacher** | `bg-blue-100` (`#dbeafe`) | `text-blue-800` (`#1e40af`) | Section stewardship, student coordination |
| **Subject Teacher** | `bg-emerald-100` (`#d1fae5`) | `text-emerald-800` (`#065f46`) | Course delivery, continuous assessment |
| **Student** | `bg-amber-100` (`#fef3c7`) | `text-amber-800` (`#92400e`) | Learner portal, personal tracking |

### 2.3 Academic Status Indicators (VTU Thresholds)
- **Safe Zone (≥ 85%)**:
  - Badge: `bg-green-100 text-green-800 border-green-200`
  - Icon: `CheckCircle2` (Emerald 600)
- **Warning Zone (75% – 84.9%)**:
  - Badge: `bg-yellow-100 text-yellow-800 border-yellow-200`
  - Icon: `AlertTriangle` (Amber 600)
- **Critical Shortage (< 75%)**:
  - Badge: `bg-red-100 text-red-800 border-red-200 animate-pulse`
  - Icon: `AlertCircle` (Rose 600)

---

## 3. Typography System

The application uses **Geist Variable** (`@fontsource-variable/geist`) as its primary sans-serif typeface, paired with system font fallbacks (`Inter`, `system-ui`, `sans-serif`).

| Level | Size | Weight | Line Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Display Heading** | 30px – 36px | Bold (700) | 1.2 | `-0.025em` | Hero section, login headlines |
| **Page Title (H1)** | 24px – 28px | Bold (700) | 1.25 | `-0.02em` | Role dashboard top headers |
| **Section Title (H2)** | 18px – 20px | Semibold (600) | 1.3 | `-0.015em` | Card section titles, modal headers |
| **Component Header (H3)** | 15px – 16px | Medium (500) | 1.4 | `0` | Table column headers, stat cards |
| **Body (Default)** | 14px | Regular (400) | 1.5 | `0` | Standard dashboard content, table rows |
| **Metadata / Caption** | 12px – 13px | Regular (400) | 1.4 | `+0.01em` | Timestamps, USNs, subtitles, tags |
| **Code / Identifier** | 12px – 13px | Mono (500) | 1.4 | `0` | Join codes, USNs, Subject codes |

---

## 4. Key Component Archetypes

### 4.1 Animated Characters Login Experience (`src/components/ui/animated-characters-login-page.tsx`)
The login screen features interactive vector characters crafted with SVG and Motion (`framer-motion`):
- **Pupil & Gaze Tracking**: Interactive math coordinates calculate cursor angle relative to SVG eye sockets, making the characters follow input focus.
- **Hands-Over-Eyes Password Peek**: When the user enters the password field, character hands animate upwards over their eyes. Toggling "show password" lowers one hand to peek.
- **Feedback Emotes**: Error states trigger head-shaking and sad mouth expressions; successful verification animates happy bouncing gestures.
- **Dedicated Mode Tabs**:
  - `Sign In`: Login via email and password with demo credential quick-fill chips in demo mode.
  - `Register`: Self-signup form enforcing Student creation with department select menu.
  - `Verify Email`: Dedicated notification state with mail illustration, instruction cards, and 60-second cooldown resend countdown.

### 4.2 Application Shell & Layout (`src/components/layout/AppLayout.tsx`)
- **Top Bar**:
  - Left: Academio brand badge, current semester tag, and institution name.
  - Center: Global academic search bar (filterable by student name, USN, subject code).
  - Right: Role switcher (disabled in cloud mode, available in demo mode), active notifications bell with unread counter, user avatar profile menu, and sign-out button.
- **Navigation Tabs**:
  - Horizontally scrollable on mobile, flex-wrapped on desktop.
  - Active tab indicated by indigo bottom border and bold typography.
- **Toast Notifications System**:
  - Positioned bottom-right with auto-dismissal after 4.5 seconds.
  - Variant support: `success` (green), `error` (red), `warning` (amber), `info` (blue).

### 4.3 KPI Stat Cards & Analytics Widgets
- Three-part structural anatomy: Icon chip (left), Large numeric metric (center), Sub-trend comparison badge (bottom right).
- Hover micro-interaction: Subtle vertical translation (`-translate-y-0.5`) with soft shadow expansion (`shadow-md`).

### 4.4 Data Tables & Interactive Lists
- Sticky header with muted background (`bg-slate-50`).
- Alternating row zebra highlighting and subtle border separators (`border-slate-100`).
- Interactive action triggers: Quick attendance toggle buttons (`P` / `A`), marks input fields with instant validation boundaries, and status pill badges.

---

## 5. Responsive Design & Breakpoint Strategy

Academio targets four core viewport classifications:

| Breakpoint | Target Devices | Layout Adaptations |
| :--- | :--- | :--- |
| **Mobile (`< 640px`)** | iPhone, Android phones | Single column layouts; login characters scaled down to 70%; horizontal scrolling tables; collapsible hamburger drawers. |
| **Tablet (`640px – 1024px`)** | iPads, Android tablets | 2-column KPI grids; responsive navigation bar; full-width modal dialogs. |
| **Desktop (`1024px – 1440px`)** | Laptops, College PCs | 3 to 4-column KPI grids; side-by-side data tables and charts; expanded multi-step forms. |
| **Wide Display (`> 1440px`)** | Faculty lab monitors | Max-width content container (`max-w-7xl mx-auto`) to prevent excessive text line lengths. |

---

## 6. Accessibility & Usability (a11y)

1. **Color Contrast Compliance**: All text-to-background combinations meet or exceed WCAG AA standards (minimum 4.5:1 ratio for normal text, 3:1 for large headers).
2. **Keyboard Traversal**:
   - Tab stops are sequentially structured across forms.
   - Modals trap focus and allow `Escape` key dismissal.
   - Select menus and buttons respond to `Enter` and `Space`.
3. **Form Error Accessibility**:
   - Form inputs with validation errors display an inline `AlertCircle` icon alongside descriptive red text linked via `aria-describedby`.
   - Screen-reader friendly `aria-live="polite"` regions for asynchronous alert updates and toast messages.

