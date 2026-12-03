# Stage 5: Renter Experience

**Status:** Built and tested locally. Awaiting review before Stage 6.
**Date:** 2026-12-02
**Written for:** the product owner (the renter journey and the rules I had to propose), and engineers building the landlord portal and viewings (Stage 6) and the agreement workflow (Stage 7).

---

## 1. What was built

**Backend (`services/api`)**

| Area            | What it does                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renter passport | Household size, preferences (areas, budget range, property types, minimum bedrooms and bathrooms, furnishing, must-have amenities and utilities, expected move-in date), and a completeness score with a list of what is missing. |
| Matching        | Rule-based. Hard requirements exclude a home; soft criteria add to a score; each match says why it fits. Brief section 4.3.                                                                                                       |
| Saved homes     | Save and unsave approved homes; list them with the listing's current details.                                                                                                                                                     |
| Enquiries       | A renter asks about a specific home. Staff with `inquiry:manage` see the queue and update status and an internal note.                                                                                                            |
| Applications    | Apply for an approved, available home. The renter's passport is snapshotted at submission. Lifecycle with staff review, information requests, the renter's reply, withdrawal, and a timeline of every decision.                   |
| Documents       | Upload a PDF, JPEG, PNG or WebP (up to 10 MB, checked by content). Stored in a private folder. Staff verify or reject with a reason. Renters can view and remove their own, except verified ones.                                 |
| Staff queues    | Enquiries, applications and documents, each behind its own permission.                                                                                                                                                            |
| Audit           | Every upload, decision, status change and application transition is written to the audit log.                                                                                                                                     |

**Web app (`apps/web`)**

- A **My home** area with a side menu: overview, passport, matched homes, saved homes, applications, enquiries.
- The overview chooses one next step from the real account state (finish passport, replace a document, reply to a request, or see matches).
- On every listing page: save, ask about the home, and apply, with the right message for signed-out, unconfirmed and landlord visitors.

The staff queues have API endpoints but **no staff screens yet**; those belong to the admin dashboard (Stage 14) and the landlord and viewing work (Stage 6).

---

## 2. Application lifecycle

```
SUBMITTED ──start review──▶ UNDER_REVIEW ──request info──▶ INFO_REQUESTED
    │                          │  ▲                             │
    │                          │  └────── renter responds ──────┘
    │                          ├──accept──▶ ACCEPTED
    │                          └──reject──▶ REJECTED
    └──renter withdraws──▶ WITHDRAWN   (also from UNDER_REVIEW and INFO_REQUESTED)
```

- A renter can have **one open application per home**.
- Requesting information and rejecting need a reason of at least 10 characters.
- Acceptance here is a decision on the **application only**. The agreement is Stage 7.

---

## 3. Matching rules

**Hard requirements** (a home that fails any of these is never shown as a match):

- Available now and approved.
- Within the renter's budget (minimum and maximum, when set).
- In one of the preferred cities (when set; the comparison ignores case).
- Has every required amenity.
- Has every utility the renter says they need (water, electricity, internet, parking).

**Soft criteria** (add to the score, shown as a percentage of the criteria the renter set):

| Criterion                       | Points                 |
| ------------------------------- | ---------------------- |
| In a preferred neighbourhood    | 25                     |
| Bedrooms exactly as requested   | 20 (more bedrooms: 10) |
| Bathrooms at least as requested | 10                     |
| A chosen property type          | 10                     |
| Furnishing as preferred         | 10                     |
| Each required amenity present   | 5 each, up to 20       |
| Each needed utility present     | 5 each                 |

The weights are the example figures from the brief, not validated values. They are constants in `matching.rules.ts`. The percentage is what the renter sees, so a match "100%" means every criterion they set is met.

---

## 4. Decisions to review

These are my proposals. Please confirm or change each one.

1. **Passport completeness.** "Ready to apply" needs four things: household size, at least one search criterion (area, budget, property type, bedroom or amenity), an expected move-in date, and an identity document (identity card or passport) that has not been rejected. The list is in `passport.rules.ts`.
2. **Email must be confirmed** before enquiring, applying or uploading documents. This keeps out fake accounts. Browsing and saving are open to anyone signed in.
3. **Limits to prevent spam.** 20 enquiries or applications per renter per day, and 10 documents kept at once. Technical safeguards; please confirm the numbers.
4. **Budget is a hard limit.** The brief asks what tolerance to allow above a renter's budget (open question BR-M5). I have not added one, so a home 1 birr above the maximum is excluded. This is the first thing to change if you want a tolerance.
5. **Passport snapshot.** An application keeps the passport as it was on the day it was sent. If the renter later changes their passport, the team still sees what was submitted. The timeline and snapshot are both kept.
6. **One open application per home.** A renter who withdraws or is rejected can apply again.
7. **Document types.** Identity card, passport, employment letter, bank statement, other. The brief says "relevant verification documents where necessary" without listing them; this list is a proposal.
8. **Who can see documents.** The renter, and staff with document review permission. Documents are never served without a check, and never by a public link.
9. **Enquiries go to the team, not the landlord.** Landlord contact details stay private (brief section 5.1). The landlord-facing flow is Stage 6.
10. **Preferences are saved as a whole.** Saving replaces the full set, so the form always matches what is stored.

---

## 5. Security and privacy

- **Documents are private.** They are stored outside any public folder, under a generated name, and served only through an authenticated endpoint. Client file names never reach the disk.
- **Documents are checked by content** (PDF, JPEG, PNG or WebP signatures), whatever the file is called.
- **Staff see only what their permission allows.** An enquiries handler cannot open documents, and a document reviewer cannot change applications. The permission tests check this.
- **Renters cannot read each other's data.** Saved homes, enquiries, applications and documents are all filtered by the renter's id. Other renters get 404.
- **Personal details in staff queues.** Enquiry and application queues show the renter's name, email and, for enquiries, phone. These are visible only to the relevant staff permission.
- **Sensitive values are not logged.** Enquiry and application messages are stored, but audit entries record only identifiers and status changes.

---

## 6. Verification

| Check                      | Result                                                                     |
| -------------------------- | -------------------------------------------------------------------------- |
| API unit tests             | 48 pass (includes the matching, application-lifecycle and passport rules). |
| API end-to-end tests       | 115 pass (auth 39, properties 43, renters 33).                             |
| Type check and lint        | Clean.                                                                     |
| Web type check (`vue-tsc`) | 0 errors.                                                                  |
| Web production build       | See the final message for this stage.                                      |

**Not verified:**

- **Clicking through the renter screens in a browser.** Every endpoint is covered by tests and every page type-checks, but I have not signed in and used the dashboard in a real browser.
- **Document viewing in the browser.** The file endpoints are tested; the "View" button's behaviour in each browser is not.
- **Mobile layout of the dashboard.** As for earlier stages.

---

## 7. Not built yet

- **Staff screens** for enquiries, applications and document review (Stage 6 for landlord and viewing work; Stage 14 for the full admin dashboard).
- **Viewing requests.** The listing page still shows "coming soon" for viewings (Stage 6).
- **Landlord view of applications.** Landlords cannot see applications yet. What they see and when is part of Stage 6 and needs a rule (brief section 5.3 restricts landlord access to a renter summary).
- **Notifications** when an application changes or a document is decided (Stage 13). Renters currently check the dashboard.
- **Document expiry and re-verification.** Passports and bank statements go out of date; there is no rule for when.
- **Renter identity verification by a third party.** Staff review documents by hand.
- **Tolerance above budget** (decision 4).
- **Search by free text** and map radius search (Stage 4 follow-up, PostGIS).

---

## 8. Files

**Backend**

- Schema and migration: `services/api/prisma/schema.prisma`, `prisma/migrations/*_renter_experience/`.
- Rules: `services/api/src/renters/application.rules.ts`, `matching.rules.ts`, `passport.rules.ts`, and their tests in `renters.rules.spec.ts`.
- Services: `services/api/src/renters/passport.service.ts` (profile, preferences, passport, matches, documents), `activity.service.ts` (saved, enquiries, applications, staff queues).
- HTTP: `renters.controller.ts` (renter area), `renter-actions.controller.ts` (save, enquire, apply on a listing), `staff-renters.controller.ts` (staff queues), `dto/renter.dto.ts`.
- Shared: `services/api/src/shared/media/upload.ts` (staging and upload options, now shared with listing media), `file-signature.ts` (documents), `media-storage.service.ts` (`commitPrivate`).
- Permissions: `renter:activity`, `inquiry:manage`, `application:review`, `document:review` in `common/access-control.ts`.
- Tests: `services/api/test/renters.e2e.ts`.

**Web**

- Layout and guards: `apps/web/layouts/portal.vue`, `composables/useRequireSignIn.ts`, `composables/usePortalData.ts`.
- Pages: `apps/web/pages/dashboard/` (overview, passport, matches, saved, applications and detail, enquiries).
- Components: `components/RenterActions.vue`, `MatchCard.vue`, `StatusBadge.vue`.
- Types: `apps/web/types/renter.ts`.

---

## 9. Changes to earlier stages

- **Permissions:** four new permissions, granted to renters, the verifier, the operations manager and the viewing coordinator as listed in `access-control.ts`.
- **Enquiry message:** now requires at least 10 characters (the rule was documented in Stage 5's design but not enforced until the tests found it).
- **Upload helper:** staging and upload options moved to `shared/media/upload.ts`; listing uploads use the same helper.
- **Listing include:** the listing query shape is exported for reuse.
- **Auth test:** the renter's permission list now includes `renter:activity`.
