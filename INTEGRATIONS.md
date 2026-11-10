# Academio — Integrations Specification & External Services

## 1. Overview

Academio integrates with external cloud infrastructure, academic regulatory frameworks, and planned third-party services to deliver an end-to-end institutional workflow.

```mermaid
graph TD
    UI[Academio React Frontend] -->|Auth & REST| Supabase[Supabase Cloud]
    Supabase -->|Database Engine| PG[(PostgreSQL 15+)]
    Supabase -->|Session / PKCE| GoTrue[Supabase GoTrue]
    UI -->|Academic Formulas| VTU[VTU Regulatory Engine]
    
    subgraph Future Integrations
        Supabase -.->|Webhooks| Email[Resend / SendGrid SMTP]
        Supabase -.->|Edge Functions| SMS[Twilio / WhatsApp Gateway]
        UI -.->|LTI 1.3 Protocol| LMS[Moodle / Canvas LMS]
    end
```

---

## 2. Active Cloud Integration: Supabase Cloud

Academio relies on Supabase as its primary Backend-as-a-Service (BaaS):

### 2.1 Supabase GoTrue (Authentication)
- **Protocol**: OAuth2 / OpenID Connect with PKCE (Proof Key for Code Exchange).
- **Session Persistence**: Managed in browser `localStorage` under `sb-<project-ref>-auth-token`.
- **Redirect URI Whitelist**: Required to include `http://localhost:3000` and `http://localhost:3000/**` to allow email confirmation links to pass authorization tokens back into the app.

### 2.2 PostgREST (Auto-Generated RESTful API)
- PostgREST provides instant OpenAPI/REST endpoints mapped to PostgreSQL tables:
  - `GET /rest/v1/classrooms_public`
  - `GET /rest/v1/subjects`
  - `GET /rest/v1/profiles`
  - `POST /rest/v1/attendance_records`
  - `POST /rest/v1/ia_marks`
- All calls automatically forward the user's JWT in the `Authorization: Bearer <token>` header, allowing PostgreSQL to evaluate Row-Level Security policies.

### 2.3 PostgreSQL Stored Procedures (RPC Interface)
Custom functions deployed in the database are invoked over RPC:
- `POST /rest/v1/rpc/request_classroom_join`
- `POST /rest/v1/rpc/respond_to_join_request`
- `POST /rest/v1/rpc/current_app_role`

---

## 3. Academic Framework Integration: VTU Regulations

Academio encodes the statutory academic requirements of **Visvesvaraya Technological University (VTU)** into its calculation engine:

### 3.1 Attendance Threshold Regulations
1. **Mandatory 75% Rule**: Under VTU regulations, a candidate must have minimum 75% aggregate attendance in each registered course to be eligible to appear for semester-end examinations.
2. **Safe Zone (≥ 85%)**: Recognized as the safe benchmark for engineering accreditation (NBA / NAAC).
3. **Condonation Zone (65% – 74.9%)**: Shortage of attendance between 65% and 75% can only be condoned on medical grounds certified by a registered medical practitioner, subject to approval by the College Principal.
4. **Detained / Not Eligible (< 65%)**: Mandatory detention with no provision for condonation; candidate must re-register for the course in a subsequent semester.

### 3.2 Continuous Internal Evaluation (CIE / IA) Rules
- VTU courses typically allocate 50 marks for Continuous Internal Evaluation:
  - 30 marks: Average of internal tests (IA-1, IA-2, IA-3).
  - 20 marks: Continuous coursework assignments, quizzes, and seminar presentations.
- Minimum passing standard in CIE is 40% (20/50). Academio alerts students and Class Teachers if a student's projected CIE falls below 40%.

---

## 4. Planned External Integrations

### 4.1 Custom Transactional Email (Resend / Amazon SES)
- **Problem**: Supabase built-in email service is limited to 3 emails/hour on free tier and often filtered by academic domains.
- **Solution**: Configure custom SMTP credentials in Supabase Dashboard → Authentication → SMTP settings using Resend or AWS SES for high-throughput, branded transactional delivery.

### 4.2 Automated Guardian Notifications (Twilio / WhatsApp Gateway)
- **Architecture**: A scheduled Supabase Edge Function or database trigger monitors `public.attendance_records`.
- **Workflow**: When a student's aggregate attendance in any subject drops below 75%, an automated webhook fires to Twilio, dispatching an SMS / WhatsApp message to the student's registered guardian phone number.

### 4.3 Learning Management System (LMS) Sync via LTI 1.3
- **Scope**: Bi-directional gradebook synchronization with institutional Moodle or Canvas instances.
- **Workflow**: Teachers create assignments in Academio, and grades automatically sync with the institution's central LMS.

