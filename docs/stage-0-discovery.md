# Stage 0 — Product Discovery

**Project:** Full-Service House Rental & Relocation Platform
**Market:** Addis Ababa, Ethiopia (expandable)
**Status:** Draft for review. No code written. Architecture requires approval before Stage 1.
**Date:** 2026-12-01

> Written for: the founding team and product/operations leads who will approve the scope, plus the engineers who will build it.

---

## 1. Summary

The platform combines four things: property discovery, a managed rental transaction, a moving/fleet operation, and post-rental services. The business is an intermediary, so the software must track the full journey, not only listings.

The MVP (Section 9) covers discovery, verified listings, inquiries, viewings, applications, a manual agreement workflow, handover, moving quotations with manual vehicle/driver assignment, and an admin dashboard. Payments, notifications beyond email, AI, neighborhood intelligence, and additional home services come after the MVP.

Several business rules are not defined in the brief (Section 8). Stages 3 onward cannot be built correctly until the blocking items in Section 8 are answered.

---

## 2. Personas

| Persona                                             | Goal                                                  | Key pain                                               | Primary modules                                   |
| --------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------- |
| **Renter — individual**                             | Find a single or small flat quickly and safely        | Scams, fake listings, unclear costs                    | Search, detail, inquiry, viewing                  |
| **Renter — family**                                 | Move to a larger house in a specific neighborhood     | Budget and school/hospital proximity, moving logistics | Search, passport, moving                          |
| **Student**                                         | Affordable room/flat near a university                | Short lease, guarantor requirements, low budget        | Search, inquiry, applications                     |
| **Professional relocating**                         | Rent close to workplace, fast move-in                 | Limited time to visit, needs remote viewing            | Matching, viewing scheduling, moving              |
| **Returning diaspora**                              | Rent while abroad or just after arrival               | Trust, no local contacts, documents                    | Verified listings, assisted process, full service |
| **Corporate HR / employer**                         | Arrange housing for staff in bulk                     | Invoicing, policy compliance, multiple properties      | Corporate package (later), finance                |
| **Landlord — individual**                           | Rent property with minimal hassle                     | Slow tenants, paperwork, late payment                  | Landlord portal, applications, agreements         |
| **Landlord — property owner with management needs** | Outsourced management                                 | Maintenance, inspections                               | Property management (later), inspections, support |
| **Operations staff**                                | Process listings, viewings, agreements, moves         | Manual coordination across many channels               | Admin dashboard, all operational modules          |
| **Fleet/dispatch coordinator**                      | Assign the right vehicle and driver without conflicts | Double-booking, wrong capacity estimates               | Fleet, moving operations                          |

---

## 3. Core User Journeys

The brief lists 20 steps. They are grouped into five journeys, each mapped to its system states.

**J1 — Discovery (public, no account required to browse)**
Search → recommended matches (with reasons) → property detail → save (requires account) → share.

**J2 — Enquiry to viewing**
Inquiry or viewing request → company confirms availability → viewing scheduled (staff assigned, reminders) → viewing outcome and feedback.

**J3 — Rental transaction**
Renter selects property → application submitted with renter passport → review → landlord communication → negotiation → terms confirmed → agreement prepared → reviewed → signed (manual) → payment status recorded → inspection → handover.

**J4 — Moving**
Moving request (addresses, date, access) → household inventory → volume/weight estimate → operations review and vehicle recommendation → quotation → customer approval → vehicle and driver assignment → schedule → pickup → in transit → delivery with evidence → completed → feedback.

**J5 — After moving**
Support ticket or maintenance request → service quote → assignment to internal staff or partner → completion → feedback. Lease renewal reminders and move-out requests.

---

## 4. Requirements

### 4.1 Functional Requirements (FR)

Priority: **M** = MVP, **L** = later stage. IDs are stable so later documents can reference them.

**Identity and access**

- FR-001 (M) Register and log in as renter, landlord or staff. Email and phone are both accepted identifiers.
- FR-002 (M) Password reset via email and/or SMS OTP.
- FR-003 (M) Role-based access with the permission matrix in Section 5.
- FR-004 (M) Staff accounts are created by an administrator only; no self-registration.
- FR-005 (L) Two-factor authentication for staff accounts.

**Property listings**

- FR-010 (M) Landlord (or staff on their behalf) creates a property with location, type, rent, advance, charges, facilities, media.
- FR-011 (M) Listings start as `DRAFT`, move to `SUBMITTED`, then `IN_VERIFICATION`, then `APPROVED` / `REJECTED` / `CHANGES_REQUESTED`. Only `APPROVED` listings are public.
- FR-012 (M) Approved listings can be `SUSPENDED` by staff and later restored, with reason recorded.
- FR-013 (M) Verification checklist: ownership documents, site visit, photos, price check, utilities confirmed. Each check is recorded with the verifier and date.
- FR-014 (M) Images (JPEG/PNG/WebP) and video (MP4) uploads with size and type validation. Stored in private object storage; public views served through resized, signed or CDN-backed URLs.
- FR-015 (M) Price history is recorded on every change.
- FR-016 (M) Last verification date and availability are shown to the public.
- FR-017 (M) Landlord phone and email are hidden from the public. Contact happens through the company.

**Search and discovery**

- FR-020 (M) Filter by city, neighborhood, price range, property type, bedrooms, bathrooms, furnished, parking, water, electricity, internet, amenities, availability.
- FR-021 (M) Sort by price, newest, relevance.
- FR-022 (M) Pagination with cursor or offset; default page size 20, max 100.
- FR-023 (M) Map view of results using PostGIS radius/bounding-box queries.
- FR-024 (M) Favorites for logged-in renters.
- FR-025 (M) Rule-based matching score with explanation strings (Section 4.3).
- FR-026 (L) Neighborhood intelligence (nearby services, distances, transport).

**Inquiries and viewings**

- FR-030 (M) Inquiry form on property detail; creates a case for staff. No landlord contact is shared at this stage.
- FR-031 (M) Viewing request with preferred date/time windows; staff confirm, reschedule or cancel.
- FR-032 (M) Staff assign a coordinator to each viewing; landlord availability is recorded.
- FR-033 (M) Viewing outcome and renter feedback captured.
- FR-034 (M) Reminders by email and in-app for upcoming viewings (SMS later).

**Applications and rental transaction**

- FR-040 (M) Renter Passport: reusable profile with preferences, household size, move-in date, and documents. Each application snapshots the passport at submission time.
- FR-041 (M) Application submission against a specific approved property.
- FR-042 (M) Staff review: accept, reject (with reason), request info.
- FR-043 (M) Negotiation log: messages and offers between landlord, renter and company, timestamped and attributed.
- FR-044 (M) Rental terms record: rent, advance, lease duration, payment schedule, responsibilities, termination conditions.
- FR-045 (M) Agreement generated from a template (PDF/DOCX) with versioning. Manual wet-ink or scanned signing is recorded.
- FR-046 (M) Transaction stages follow the brief's ten-stage state machine; invalid transitions are rejected by the backend.
- FR-047 (M) Payment status is recorded manually (amount, date, method, reference). No automatic collection in MVP.
- FR-048 (M) Handover record with keys, meter readings and inspection link.

**Inspection**

- FR-050 (L, Stage 8) Templates by room, checklists, photos, damage records, acknowledgments, move-in vs move-out comparison.

**Moving**

- FR-060 (M) Moving request form: pickup/destination address, date/time, floor, elevator, parking/loading access, special handling, contact.
- FR-061 (M) Inventory by category (bedroom, living room, kitchen, electronics, other) with item name, quantity, dimensions, weight, fragility, handling notes, optional photo.
- FR-062 (M) Volume estimate: Σ (L × W × H × Q) per item, with unit normalization (see Section 8, BR-M1).
- FR-063 (M) Vehicle recommendation from capacity rules; operations must approve it.
- FR-064 (M) Quotation generated by operations, sent to customer, approved or rejected.
- FR-065 (M) Status flow: Requested → Inventory Submitted → Assessment → Quotation Sent → Approved → Scheduled → In Transit → Delivered → Completed, with Cancelled and Issue Reported as side states.
- FR-066 (M) Manual vehicle and driver assignment. The system blocks overlapping assignments for the same vehicle or driver on the same time window.
- FR-067 (M) Pickup and delivery confirmation with photo evidence and signatures.
- FR-068 (L) Route and distance-based pricing.

**Fleet**

- FR-070 (M) Vehicle registry: registration, category, cargo dimensions, max volume, max payload, ownership type (company / partner), status.
- FR-071 (M) Driver registry linked to vehicles and partners.
- FR-072 (M) Maintenance records; vehicle marked unavailable during maintenance.
- FR-073 (M) Transport partners as a separate entity from vehicles.

**Finance (MVP scope limited)**

- FR-080 (M) Company-service quotations and invoices (moving, service fees), each with a line-item breakdown.
- FR-081 (M) Manual payment recording against invoices; receipts generated.
- FR-082 (M) Full audit trail of payment changes. Duplicate payment references are rejected.
- FR-083 (L) Chapa integration (MVP-ready only after Section 8 BR-F items are settled).
- FR-084 (L) Telebirr and other providers after evaluation.
- FR-085 (L) Commissions, refunds, partner payables, financial reports.

**Notifications**

- FR-090 (M) Email notifications for registration, inquiries, viewings, applications, agreements, moving quotations, schedules, delivery.
- FR-091 (M) In-app notification list with read state.
- FR-092 (L) SMS, Telegram.
- FR-093 (L) Notification templates, preferences, delivery history, scheduled reminders.

**Support**

- FR-100 (L) Support tickets with messages and status.
- FR-101 (L) Maintenance request intake; routing to partners.

**Administration**

- FR-110 (M) Admin dashboard with: total properties, active listings, pending verification, renters, landlords, new inquiries, pending viewings, completed rentals, active moves, available vehicles, pending payments.
- FR-111 (M) Activity log (who did what, when) for all admin write actions.
- FR-112 (M) Configurable service fees and commissions via system settings, with effective dates. Never hard-coded.
- FR-113 (M) Basic reports: listings by status, inquiries, viewings, rentals, moves by status.

**Public website**

- FR-120 (M) Home, browse, property detail, about, how it works, moving services, contact, FAQ, login/register.
- FR-121 (M) SEO: server-rendered property pages with metadata and structured data.
- FR-122 (M) Localization-ready strings (English first; Amharic later).

### 4.2 Non-Functional Requirements (NFR)

| ID      | Area            | Requirement                                                                                                                                                    |
| ------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFR-001 | Performance     | Search results p95 < 800 ms at 50k listings; detail page p95 < 500 ms server time.                                                                             |
| NFR-002 | Mobile          | Usable on mid-range Android phones on 3G/4G; images lazy-loaded and resized. Total page weight target < 1.5 MB on first view.                                  |
| NFR-003 | Security        | OWASP ASVS Level 2 as the target. Passwords with argon2id or bcrypt. JWT or session cookies with rotation.                                                     |
| NFR-004 | Privacy         | Private documents (IDs, agreements, inspection photos) never publicly reachable. Signed, short-lived URLs only.                                                |
| NFR-005 | Data integrity  | Foreign keys and check constraints in PostgreSQL. Money stored as integer minor units (cents) with currency code `ETB`.                                        |
| NFR-006 | Concurrency     | Vehicle and driver double-booking prevented at the database level (exclusion constraint on time ranges).                                                       |
| NFR-007 | Auditability    | Append-only audit log for all status changes and money-related writes.                                                                                         |
| NFR-008 | Availability    | 99.5% monthly uptime target for MVP. Daily encrypted backups with a tested restore procedure.                                                                  |
| NFR-009 | Observability   | Structured logs, error tracking (Sentry), uptime checks, basic metrics dashboard.                                                                              |
| NFR-010 | Localization    | All user-facing strings externalized. Dates in Ethiopian and Gregorian calendars (Gregorian default; Ethiopian display later). Phone numbers in `+251` format. |
| NFR-011 | Accessibility   | WCAG 2.1 AA for public pages; accessible colour contrast on all states.                                                                                        |
| NFR-012 | Maintainability | Modular monolith with enforced module boundaries (lint rule or import check). Test coverage target 70% on business logic.                                      |
| NFR-013 | Scalability     | Horizontal scale of the API is possible behind a load balancer; the database is the expected bottleneck, not the app.                                          |
| NFR-014 | Legal retention | Retention periods per data category, configurable once confirmed (see BR-L4).                                                                                  |

### 4.3 Matching Rules (MVP)

Rule-based, deterministic, explainable. Each property gets a score and a list of satisfied and unsatisfied criteria.

Hard filters (exclude the property if violated):

- Status is `APPROVED` and availability is open for the renter's move-in date.
- Rent is within the renter's budget range (budget ceiling; warn when up to a configured margin above, see BR-M5).
- City matches the renter's preferred city.

Soft scoring (weights are configurable, defaults are proposals to confirm):

- Neighborhood in preferred list: +25
- Bedrooms equal to requirement: +20 (±1 bedroom: +10)
- Bathrooms ≥ requirement: +10
- Property type matches preference: +10
- Furnishing matches preference: +10
- Required amenities present: +5 each, capped at +20
- Parking / water / electricity / internet as required: +5 each

The explanation string is built from satisfied criteria, for example: "Matches your budget, your preferred neighbourhood and your two-bedroom requirement."

AI-based recommendations are explicitly out of scope until Stage 15.

---

## 5. Permission Matrix (MVP)

Legend: **C** create, **R** read, **U** update, **D** delete/archive, **A** approve/decide, **—** no access. "Own" means only records linked to the actor.

| Resource                            | Visitor | Renter                  | Landlord                         | Ops Manager                | Verifier                | Viewing Coord.                    | Moving Coord. | Finance | Super Admin |
| ----------------------------------- | ------- | ----------------------- | -------------------------------- | -------------------------- | ----------------------- | --------------------------------- | ------------- | ------- | ----------- |
| Approved property (public)          | R       | R                       | R                                | R                          | R                       | R                                 | R             | R       | R           |
| Unapproved property                 | —       | —                       | R own                            | R                          | R, U (verification)     | R                                 | —             | —       | R, U, A     |
| Property create/edit                | —       | —                       | C, U own (before approval)       | U                          | U (verification fields) | —                                 | —             | —       | C, U, D     |
| Property approve/reject/suspend     | —       | —                       | —                                | A                          | A (recommend)           | —                                 | —             | —       | A           |
| Landlord profile                    | —       | —                       | C, U own                         | R                          | R                       | R                                 | —             | —       | R, U        |
| Landlord private contact            | —       | —                       | R own                            | R                          | R                       | R (only when assigned to viewing) | —             | —       | R           |
| Renter profile & passport           | —       | C, U, R own             | —                                | R                          | R (docs only)           | R                                 | R (moving)    | —       | R, U        |
| Identity documents                  | —       | C, R own                | —                                | R (for application review) | R                       | —                                 | —             | —       | R           |
| Inquiry                             | C       | C                       | R (on own properties)            | R, U                       | R                       | R, U                              | —             | —       | R, U        |
| Viewing                             | C       | C, R own                | R (own properties)               | R, U, A                    | —                       | C, R, U                           | —             | —       | R, U        |
| Application                         | —       | C, R own                | R (own properties, summary only) | R, U, A                    | R                       | —                                 | —             | —       | R, U, A     |
| Rental agreement                    | —       | R own (parties)         | R own (parties)                  | R, U                       | R                       | —                                 | —             | R       | R, U, A     |
| Moving request                      | —       | C, R own                | —                                | R, U                       | —                       | —                                 | R, U          | —       | R, U        |
| Inventory                           | —       | C, U own (before quote) | —                                | R, U                       | —                       | —                                 | R, U          | —       | R, U        |
| Quotation                           | —       | R, A own (approve)      | —                                | R, U, C                    | —                       | —                                 | R, C, U       | R       | R, U, A     |
| Vehicle / driver registry           | —       | —                       | —                                | R, U                       | —                       | —                                 | R, U          | —       | R, U, D     |
| Assignments                         | —       | —                       | —                                | R, U                       | —                       | —                                 | R, C, U       | —       | R, U, D     |
| Invoices / payments                 | —       | R own                   | —                                | R                          | —                       | —                                 | —             | R, C, U | R, U, D     |
| Support ticket                      | —       | C, R own                | —                                | R, U                       | —                       | —                                 | —             | —       | R, U        |
| Audit log                           | —       | —                       | —                                | R                          | —                       | —                                 | —             | R       | R           |
| Staff & roles                       | —       | —                       | —                                | —                          | —                       | —                                 | —             | —       | R, U, C     |
| System settings (fees, commissions) | —       | —                       | —                                | —                          | —                       | —                                 | —             | R       | R, U        |

Rules:

- Landlords see renter identity only as a summary (name, household size, verification status) until the renter consents to sharing more.
- Staff access is least-privilege. Moving coordinators cannot see payment records. Verifiers cannot approve their own verifications.
- Every write by staff is logged with actor, role, before/after, and timestamp.

---

## 6. System Architecture (Proposed)

### 6.1 Shape

A **modular monolith** on NestJS, one deployable backend, with one PostgreSQL database and one Redis instance. Modules follow the brief's Section 7 list. Modules communicate through an internal service interface and domain events, never by reading each other's tables directly.

```
apps/
  web-public/        Nuxt 3 (SSR) — public site, SEO pages
  web-portal/        Nuxt 3 (SPA-capable) — renter + landlord portals
  web-admin/         Nuxt 3 — internal dashboard
services/
  api/               NestJS modular monolith (REST, Swagger, class-validator)
    modules/
      auth/ users/ properties/ landlords/ renters/ preferences/ matching/
      inquiries/ viewings/ applications/ agreements/ inspections/
      moving/ inventory/ fleet/ services/ payments/ notifications/
      support/ reports/ admin/
    shared/          guards, pipes, filters, logger, config, events
  worker/            BullMQ processors (notifications, reminders, image processing)
packages/
  api-client/        generated from OpenAPI
  shared-types/      enums and DTO types shared across frontends
  i18n/              translation files
infra/
  docker/            Dockerfiles, docker-compose.yml
  ci/                GitHub Actions workflows
docs/
```

Frontend split note: the public website is SSR for SEO. Portals and admin can be client-rendered. All three share components from a single UI package.

### 6.2 Data and storage

- **PostgreSQL 16 + PostGIS** for relational data and location queries.
- **Prisma** for schema, migrations and typed queries.
  - **Technical note:** Prisma has limited native support for PostGIS geometry types. Location columns will use `Unsupported("geography(Point,4326)")` and PostGIS queries will go through `$queryRaw` in a repository layer. This is a known trade-off, not a blocker. Alternative: a thin raw-SQL repository for location search only.
- **Redis** for BullMQ queues, rate-limit counters and short-lived caches (search result caching only where measured necessary).
- **Object storage** (Cloudflare R2 or S3-compatible) with three buckets or prefixes: `public-media` (served via CDN), `private-docs` (signed URLs only), `generated` (agreements, reports, receipts).

### 6.3 Key technical decisions

| Decision            | Choice                                                                                                                       | Reason                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Architecture        | Modular monolith                                                                                                             | Single team, early product; microservices add operational cost without benefit. |
| API style           | REST + OpenAPI, versioned under `/api/v1`                                                                                    | Matches brief; easy for mobile and partners later.                              |
| Auth                | Short-lived access token + rotating refresh token (httpOnly cookie for web)                                                  | Standard, revocable sessions (`UserSession`).                                   |
| Money               | Integer minor units, currency `ETB`, decimal-free arithmetic                                                                 | Avoids rounding errors in quotations and payments.                              |
| State machines      | Explicit transition tables in backend code, one per workflow (property, application, agreement, moving)                      | Enforces the brief's stages and prevents invalid jumps.                         |
| Concurrency         | DB exclusion constraints for vehicle/driver time overlap; optimistic locking (`version` column) on quotations and agreements | Meets development rules 10 and 11.                                              |
| Background jobs     | BullMQ on Redis; idempotency keys on payment and notification jobs                                                           | Prevents duplicate sends and duplicate payment processing.                      |
| Deterministic logic | Pricing, capacity, matching and payment rules are backend code with unit tests; AI never decides them                        | Brief section 6 requirement.                                                    |
| Hosting (MVP)       | Docker on Dokploy or a small AWS footprint; decide after cost estimate                                                       | Brief lists both; neither is clearly better without budget data.                |
| Observability       | Sentry for errors, structured JSON logs, uptime monitor, Metabase on a read replica or read-only role for reports            | Matches brief section 6.                                                        |

### 6.4 Security baseline

- Argon2id password hashing. Login rate limiting per IP and per account.
- Private file access only through short-lived signed URLs checked against the requesting actor's permission.
- Audit log is append-only at the database role level (no UPDATE/DELETE grant for the app role).
- Separate database roles: app role, migration role, read-only reporting role.
- Secrets in environment variables managed by the hosting platform; none committed to git.
- Input validation at the DTO boundary (class-validator) and file validation on upload (type sniffing, size limits, malware scan when available).

---

## 7. Database

### 7.1 Entity-relationship diagram (MVP core)

The full brief lists about 90 entities. The diagram below shows the MVP core. Other entities from the brief are placed in later stages and are not dropped.

```mermaid
erDiagram
    USER ||--o{ USER_ROLE : has
    ROLE ||--o{ USER_ROLE : assigned
    ROLE ||--o{ ROLE_PERMISSION : grants
    PERMISSION ||--o{ ROLE_PERMISSION : in
    USER ||--o{ USER_SESSION : opens
    USER ||--o| LANDLORD_PROFILE : owns
    USER ||--o| RENTER_PROFILE : owns
    RENTER_PROFILE ||--o| RENTER_PREFERENCE : sets
    RENTER_PROFILE ||--o{ RENTER_DOCUMENT : uploads
    RENTER_PROFILE ||--o{ SAVED_PROPERTY : saves
    LANDLORD_PROFILE ||--o{ PROPERTY : lists
    PROPERTY }o--|| PROPERTY_TYPE : is
    PROPERTY ||--|| PROPERTY_LOCATION : located_at
    PROPERTY ||--o{ PROPERTY_IMAGE : has
    PROPERTY ||--o{ PROPERTY_VIDEO : has
    PROPERTY ||--o{ PROPERTY_AMENITY : has
    PROPERTY ||--o{ PROPERTY_AVAILABILITY : has
    PROPERTY ||--o{ PROPERTY_PRICE_HISTORY : records
    PROPERTY ||--o{ PROPERTY_VERIFICATION : verified_by
    PROPERTY ||--o{ PROPERTY_INSPECTION : inspected_by
    PROPERTY ||--o{ RENTAL_INQUIRY : receives
    PROPERTY ||--o{ VIEWING_APPOINTMENT : hosts
    PROPERTY ||--o{ RENTAL_APPLICATION : receives
    RENTAL_APPLICATION }o--|| RENTER_PROFILE : by
    RENTAL_APPLICATION ||--o{ APPLICATION_REVIEW : reviewed_in
    RENTAL_APPLICATION ||--o{ RENTAL_NEGOTIATION : negotiated_in
    RENTAL_APPLICATION ||--o| RENTAL_AGREEMENT : results_in
    RENTAL_AGREEMENT ||--o{ AGREEMENT_PARTY : binds
    RENTAL_AGREEMENT ||--o{ AGREEMENT_DOCUMENT : has
    RENTAL_AGREEMENT ||--o{ AGREEMENT_SIGNATURE : signed_by
    RENTAL_AGREEMENT ||--o{ RENTAL_PAYMENT_RECORD : pays
    RENTAL_AGREEMENT ||--o| PROPERTY_HANDOVER : ends_in
    RENTAL_AGREEMENT ||--o{ MOVING_REQUEST : triggers
    MOVING_REQUEST ||--o{ MOVING_ADDRESS : uses
    MOVING_REQUEST ||--|| MOVING_INVENTORY : has
    MOVING_INVENTORY ||--o{ INVENTORY_ITEM : contains
    INVENTORY_ITEM }o--|| INVENTORY_CATEGORY : in
    MOVING_REQUEST ||--o{ MOVING_QUOTATION : quoted_as
    MOVING_REQUEST ||--o{ MOVING_ASSIGNMENT : assigned_via
    MOVING_REQUEST ||--o{ MOVING_STATUS_HISTORY : logs
    MOVING_REQUEST ||--o| DELIVERY_CONFIRMATION : confirmed_by
    MOVING_ASSIGNMENT }o--|| VEHICLE : uses
    MOVING_ASSIGNMENT }o--|| DRIVER : driven_by
    VEHICLE }o--|| VEHICLE_CATEGORY : is
    VEHICLE }o--o| TRANSPORT_PARTNER : owned_by
    DRIVER }o--o| TRANSPORT_PARTNER : works_for
    VEHICLE ||--o{ VEHICLE_MAINTENANCE : serviced
    VEHICLE ||--o{ VEHICLE_AVAILABILITY : open_when
    PAYMENT ||--o{ PAYMENT_TRANSACTION : split_into
    INVOICE ||--o{ PAYMENT : settled_by
    PAYMENT ||--o| RECEIPT : issues
    INVOICE }o--|| USER : billed_to
    SUPPORT_TICKET ||--o{ TICKET_MESSAGE : contains
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ AUDIT_LOG : acts_in
```

### 7.2 Modelling rules

- UUID primary keys (`uuid` type). Human-readable references (for example property reference `PR-000123`) are separate unique columns.
- Every table has `created_at`, `updated_at`. Status-bearing tables also have `status`, `status_changed_at`.
- Money: `amount_minor bigint`, `currency char(3) default 'ETB'`. Checks enforce non-negative amounts where applicable.
- Vehicle and driver overlap: exclusion constraint on `tstzrange` per vehicle/driver for non-cancelled assignments.
- Property location: `geography(Point, 4326)` with a GIST index.
- Soft delete is allowed only for master data. Transaction, payment and audit records are never deleted.
- `AuditLog` and `ActivityLog` are both kept: audit = security-relevant changes (who changed what); activity = user actions and page-level usage (for analytics).

### 7.3 MVP vs later tables

- **MVP:** Identity (User, Role, Permission, UserRole, UserSession, UserVerification, UserDocument), Property core, Landlord, Renter core, Rental (inquiry, viewing, application, review, negotiation, agreement, agreement parties/document/signature, payment record, handover), Moving core, Fleet core, Finance core (Invoice, Payment, Receipt), Notification (basic), AuditLog, SystemSetting.
- **Later:** PropertyInspection details, ServiceCategory/Provider/Request/Quotation/Assignment/Feedback, Refund, Commission, CompanyExpense, FinancialRecord, SupportTicket and TicketMessage, NotificationTemplate, CommunicationLog, OperationalReport, ActivityLog (if not needed earlier), ServiceFeedback.

---

## 8. Missing or Unclear Business Rules

These are the questions that block correct implementation. Each has an ID so answers can be recorded against it.

**Blocking for MVP** (answers needed before the relevant stage starts)

| ID    | Stage | Question                                                                                                                                                                                                 | Why it matters                                                                                                |
| ----- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| BR-M1 | 9     | Units: are dimensions entered in cm or m? Weight in kg? Is the volume formula applied with a safety factor (for example +15%)?                                                                           | Without units, all estimates are wrong.                                                                       |
| BR-M2 | 9     | Vehicle capacity figures: what are the real cargo dimensions and payload of each vehicle category? Are these from partner data?                                                                          | Recommendations depend on them. Brief says "do not invent pricing"; capacities also must come from real data. |
| BR-M3 | 9     | Loading rules: which items can be stacked, and what is the packing efficiency factor (usable volume ÷ nominal volume)?                                                                                   | Volume formula alone overstates or understates the truck needs.                                               |
| BR-M4 | 9     | Moving price model: flat fee, per-distance, per-volume, per-floor, minimum charge, time windows? Who sets prices?                                                                                        | Required for quotation generation. The brief forbids inventing prices.                                        |
| BR-M5 | 5     | Budget tolerance for matching: how far above the renter's budget can a listing be shown?                                                                                                                 | Affects search results and trust.                                                                             |
| BR-A1 | 7     | Legal validity: what lease form is valid under Ethiopian civil law for this use? Is registration, notarisation or a kebele/municipal step needed? Does the company need a real-estate brokerage licence? | Agreement templates and company role depend on this. Requires a lawyer's answer.                              |
| BR-A2 | 7     | Deposit and advance rules: is the "advance payment" a deposit, prepaid rent, or both? Is there a cap? Refund conditions?                                                                                 | Agreement data model and payment flows.                                                                       |
| BR-A3 | 7     | Who signs as the company's representative: is the company a party to the lease, an agent, or a witness?                                                                                                  | Changes the agreement content and liability.                                                                  |
| BR-F1 | 11    | Commission and fee schedule: what % or flat fee, who pays (landlord, renter, both), and when is it due?                                                                                                  | Core revenue logic. Must be configurable (brief section 3).                                                   |
| BR-F2 | 11    | Payment flow: will the company ever hold money? (The brief says no escrow without legal/financial arrangements.) Confirm: MVP records payments only, never collects rent.                                | Determines regulatory exposure and payment design.                                                            |
| BR-F3 | 11    | VAT and tax: is the company VAT-registered? Are service invoices issued in ETB with VAT? Withholding applied on commissions?                                                                             | Invoice format and totals.                                                                                    |
| BR-F4 | 11    | Refund policy for company services (moving cancellations, late cancellations, failed deliveries).                                                                                                        | Needed for the refund model and customer terms.                                                               |
| BR-V1 | 3     | Verification standard: which documents prove landlord ownership (title deed, kebele certificate, tax ID)? What is verified on-site? Re-verification frequency?                                           | Defines the verification module and the "last verified" claim shown publicly.                                 |
| BR-V2 | 5     | Renter identity: which documents are required (national ID, passport, employment letter, guarantor)? Are they checked by staff only, or by a third-party service?                                        | Affects data collection and privacy obligations.                                                              |
| BR-V3 | 6     | Viewing rules: minimum notice, maximum viewings per day, cancellation window, who pays if the landlord does not show?                                                                                    | Scheduling logic.                                                                                             |

**Non-blocking but should be decided before launch**

| ID     | Question                                                                                                                                                                                                   |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-L1  | Which cities are in scope after Addis Ababa, and do listing rules differ by city?                                                                                                                          |
| BR-L2  | Listing packages for landlords: what tiers exist and what do they include? (Needed for revenue, not MVP.)                                                                                                  |
| BR-L3  | Property management fee model for owners who outsource management.                                                                                                                                         |
| BR-L4  | Data retention: how long are identity documents, agreements, inspection photos and payment records kept? Consent wording.                                                                                  |
| BR-L5  | Personal data protection: Ethiopia has enacted a personal data protection law. Confirm the current obligations and the registration/notice requirements with counsel before collecting identity documents. |
| BR-L6  | Dispute handling: who arbitrates landlord–renter disputes, and what does the company's role cover?                                                                                                         |
| BR-L7  | Damage liability during moves: insurance responsibility, claim process, maximum compensation. Required before the first paid move.                                                                         |
| BR-L8  | Third-party drivers and vehicles: contract terms, insurance, and payment cycle to partners.                                                                                                                |
| BR-L9  | Corporate relocation packages: pricing, billing account structure, contract terms.                                                                                                                         |
| BR-L10 | Staff roles: exact list of internal roles and who approves each permission (see Section 5 — proposed).                                                                                                     |
| BR-L11 | Support hours and SLAs for tickets and viewings.                                                                                                                                                           |
| BR-L12 | Brand: language and tone for the public site and notifications (English first; Amharic copy owner).                                                                                                        |

---

## 9. MVP Scope

Matches section 14 of the brief, with decisions made explicit.

**In MVP**

- Public site (FR-120 to FR-122), search and filters (FR-020 to FR-023), property detail, favorites (FR-024), inquiries (FR-030), viewing requests and staff scheduling (FR-031 to FR-034).
- Renter registration, passport (FR-040), applications (FR-041 to FR-042).
- Landlord portal: create and edit listings, upload media, verification queue (FR-010 to FR-017).
- Transaction records: negotiation log, terms, agreement generated from template, manual signing record, manual payment status, handover (FR-043 to FR-048).
- Moving: request form, inventory, volume estimate, vehicle recommendation, manual approval, quotation, manual vehicle/driver assignment, status flow, delivery confirmation (FR-060 to FR-067 excluding FR-068).
- Fleet registry (FR-070 to FR-073), company service invoices and manual payment records (FR-080 to FR-082).
- Admin dashboard, role-based access, activity log, basic reports (FR-110 to FR-113).
- Email notifications and in-app list (FR-090, FR-091).

**Out of MVP**

- Online payment (Chapa, Telebirr) — FR-083, FR-084.
- SMS, Telegram notifications — FR-092, FR-093 (Email covers MVP).
- Inspection module detail (FR-050) — MVP uses a simple handover note with photos; full inspection in Stage 8.
- Neighborhood intelligence (FR-026), route pricing (FR-068).
- Support tickets and additional home services (Stage 12, FR-100, FR-101).
- AI features (Stage 15).
- Commissions, refunds, partner payables, financial reports (FR-085).
- Ethiopian-calendar display, Amharic UI.
- Corporate packages (BR-L9).

**Decision for approval:** Should the MVP include a _manual_ commission or fee calculation for each deal (recorded by staff) rather than automated? This document assumes **yes**, because BR-F1 is unanswered.

---

## 10. Implementation Milestones

Durations are relative sizing, not commitments. They assume a small team (2 full-stack engineers, 1 designer part-time, 1 product owner). Adjust after Stage 0 sign-off.

| Milestone                   | Stages                         | Exit criteria                                                                                                         |
| --------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **M0 — Discovery sign-off** | 0                              | This document approved. BR-M1 to BR-M4 and BR-A1 to BR-A3 answered or assigned.                                       |
| **M1 — Foundation**         | 1, 2                           | Docker Compose runs API, DB, Redis, worker, web apps. Auth works; access control tests pass.                          |
| **M2 — Listings live**      | 3, 4                           | Landlord can submit; staff can approve; approved listings appear on public site with search, map, detail and inquiry. |
| **M3 — Renter and viewing** | 5, 6                           | Renter passport, applications, viewing scheduling, landlord portal functional end to end.                             |
| **M4 — Transaction**        | 7, 8                           | Application → agreement → signing record → handover, with audit trail. Inspection MVP form.                           |
| **M5 — Moving**             | 9, 10                          | Moving request → inventory → estimate → quote → assignment → delivery, with overlap prevention.                       |
| **M6 — Money (manual)**     | 11 (MVP subset)                | Invoices, manual payments, receipts; BR-F items resolved.                                                             |
| **M7 — Operations**         | 14 (MVP subset)                | Admin dashboard and reports used in a live pilot.                                                                     |
| **M8 — Pilot launch**       | 16, 17                         | Security and permission tests pass; production deployed; pilot with a small set of landlords and renters.             |
| **M9+ — Growth**            | 12, 13, 15 and online payments | Prioritised by pilot data.                                                                                            |

Stage 0 approval gates M1. Stage 1 cannot start until the architecture (Section 6) and the database approach (Section 7) are approved.

---

## 11. Technical Risks

| ID    | Risk                                                                                                                | Likelihood | Impact    | Mitigation                                                                                                                  |
| ----- | ------------------------------------------------------------------------------------------------------------------- | ---------- | --------- | --------------------------------------------------------------------------------------------------------------------------- |
| TR-1  | Payment provider onboarding (Chapa, Telebirr) is slow or requires business documents the company does not yet have. | High       | High      | Start merchant applications early. MVP is manual-payment, so launch does not wait on it.                                    |
| TR-2  | Legal form of lease and company's role unclear (BR-A1–A3).                                                          | High       | High      | Get a local lawyer's review before Stage 7. Keep templates as data, not code.                                               |
| TR-3  | Addresses in Addis are often informal (landmarks, kebele names). Map geocoding may be inaccurate.                   | High       | Medium    | Store landmark text plus coordinates; allow manual pin placement; show "approximate location" when the pin is not verified. |
| TR-4  | Map data licensing and cost (Mapbox vs Google Maps).                                                                | Medium     | Medium    | Compare coverage and cost for Addis specifically; abstract map provider behind an interface.                                |
| TR-5  | Vehicle capacity and pricing data unavailable, so estimates are unreliable.                                         | High       | High      | Launch with operations-approved estimates; log actual vs estimated volume to calibrate.                                     |
| TR-6  | Prisma + PostGIS friction.                                                                                          | Medium     | Low       | Raw SQL repository for location queries; keep geometry logic in one module.                                                 |
| TR-7  | Scope size (17 stages). Risk of building too much before pilot.                                                     | High       | High      | Enforce MVP scope (Section 9); require stage sign-off as the brief states.                                                  |
| TR-8  | Duplicate payment or double vehicle booking.                                                                        | Medium     | High      | DB constraints, idempotency keys, exclusion constraints, tests for concurrent requests.                                     |
| TR-9  | Privacy exposure of identity documents and agreements.                                                              | Medium     | Very high | Private bucket, signed URLs, permission tests, access logging, retention policy (BR-L4).                                    |
| TR-10 | Unreliable connectivity and mobile data costs for users.                                                            | High       | Medium    | Light pages, image resizing, SMS fallback later, WhatsApp/Telegram as later channels.                                       |
| TR-11 | SMS delivery reliability and cost in Ethiopia.                                                                      | Medium     | Medium    | Email for MVP; evaluate local SMS providers before enabling SMS.                                                            |
| TR-12 | Amharic and local-language support later requires layout changes (font, text length).                               | Medium     | Low       | Externalise strings from day one; test with longer strings.                                                                 |
| TR-13 | Operations team capacity: manual approvals (listings, viewings, quotes) become a bottleneck.                        | High       | High      | Build queues and SLA indicators into the dashboard early; measure time per step.                                            |
| TR-14 | Damage claims during moves without an insurance or liability policy.                                                | Medium     | High      | Resolve BR-L7 before first paid move; photo evidence at pickup and delivery is mandatory in MVP.                            |

---

## 12. Proposed Next Steps

1. **Review this document.** Confirm the MVP scope in Section 9 and the architecture in Section 6.
2. **Answer the blocking business rules** in Section 8 (at minimum BR-M1 to BR-M4, BR-A1 to BR-A3, BR-F1 and BR-F2). Assign owners for the rest.
3. **Decide the open architecture points:**
   - Hosting: Dokploy on a single VPS, or AWS? (Recommendation: Dokploy for MVP to keep cost low; revisit at pilot.)
   - Map provider: Mapbox or Google Maps? (Recommendation: decide after a coverage test on 20 real Addis addresses.)
   - Identity: email + phone, or email only for MVP? (Recommendation: email for login; phone required on profile for contact.)
4. **Approve the ER diagram** (Section 7) and permission matrix (Section 5).
5. **Get legal review** on the lease approach (BR-A1) before Stage 7 is scheduled.
6. **Start Stage 1** only after steps 1–4 are signed off.

---

## Appendix A — Brief items deliberately not designed yet

These appear in the brief but are not designed in Stage 0 because they depend on unanswered business rules or later stages:

- Detailed corporate relocation packages (BR-L9).
- Service partner marketplace logic for cleaning, plumbing, electrical, painting (Stage 12).
- AI features (Stage 15). When designed, they must not approve transactions, make legal decisions, or override deterministic rules.
- Ethiopian calendar support.
- Telebirr and other payment providers beyond Chapa.

## Appendix B — Decisions made in this draft (to review)

- Modular monolith on NestJS with separate Nuxt apps for public, portals and admin.
- Money stored as integer ETB minor units.
- Matching weights in Section 4.3 are proposed defaults, not validated values.
- Permission matrix in Section 5 is a proposal.
- MVP payments are recorded manually. The company does not collect rent in MVP.
- Landlord contact details are hidden until the company shares them, to match the brief's privacy default.
