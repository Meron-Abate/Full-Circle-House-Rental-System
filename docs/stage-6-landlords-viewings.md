# Stage 6: Landlord Portal and Viewings

**Status:** Built and tested locally. Awaiting review before Stage 7.
**Date:** 2026-12-02
**Written for:** the product owner (the landlord and viewing rules), and engineers building the agreement workflow (Stage 7) and reminders (Stage 13).

---

## 1. What was built

**Landlord portal** (`/landlord`, signed in as a landlord)

| Screen         | What it does                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview       | Counts of live listings, listings in review, viewing times waiting for an answer, and applications. Flags listings that need changes. Edit the name shown on listings.                     |
| My listings    | All listings with plain-language status, filterable (changes needed, waiting, live, drafts).                                                                                               |
| Add a home     | The full listing form. Saves a draft, then opens the listing to add photos.                                                                                                                |
| Listing editor | Edit details (version-checked, so a stale copy cannot overwrite newer changes), add and remove photos, send for checking, mark available or not, and see the team's notes and the history. |
| Viewings       | Viewings of the landlord's homes. When the team proposes a time, accept it or suggest another. The renter's first name only.                                                               |
| Applications   | Applications the team has passed on: a summary of each renter, with no contact details or documents.                                                                                       |

**Viewings** (new across the app)

- A renter asks to see a home by giving an earliest and latest time, and an optional note.
- The team proposes a time. The landlord accepts it or declines it.
- The team records the outcome, or marks a no-show, or cancels with a reason.
- A renter can cancel an open viewing, and can give feedback (1–5 and a comment) once the viewing has taken place.

**Team screens** (`/staff`, for signed-in staff)

- **Listing review:** the queue, oldest first. Start a review, run the five checks, then approve and publish, request changes, or reject. Requests and rejections need a reason of at least 10 characters, which the landlord reads.
- **Viewings:** propose or suggest a time, record completion, no-show, or cancel with a reason. The full renter contact details are shown to the team only.

---

## 2. Viewing lifecycle

```
REQUESTED ──team proposes a time──▶ PROPOSED ──landlord accepts──▶ CONFIRMED ──completed──▶ COMPLETED
    ▲                                  │                              │
    └──── landlord declines ───────────┘                              ├──renter did not come──▶ NO_SHOW
                                                                      │
CONFIRMED ──team proposes another time──▶ PROPOSED                    │
REQUESTED / PROPOSED / CONFIRMED ──cancel (renter or team)──▶ CANCELLED
```

Every change is one database transaction, guarded by the status it started from, and written to the audit log.

---

## 3. Decisions to review

These are proposals. The brief leaves them open.

1. **Who arranges the time.** The renter gives a window; the team proposes a time; the landlord accepts or declines. Landlords do not pick a time themselves. This keeps the team in control of every viewing (brief section 5.5).
2. **Windows.** A renter's window may be up to 14 days wide, and must start at least 60 minutes from now. Proposed times must also be at least 60 minutes away.
3. **Declining clears the time.** When a landlord declines, the proposed time is removed, so the team must propose a new one. No time stays attached to a request nobody accepted.
4. **What the landlord sees about the renter.** For viewings: the renter's first name only. For applications: first name, household size, whether their identity document is verified, expected move-in date, and the message they wrote. Never email, phone, or documents. The team shares full details when a viewing is confirmed (brief section 5.2 and 5.3).
5. **When the landlord sees an application.** Only once the team has moved it past "submitted" (under review, information requested, accepted, or not taken forward). The team screens first, so landlords are not contacted directly by people the team has not checked. The brief lists "review applications" under landlord capabilities; this rule is how that happens. Please confirm.
6. **Feedback once, after the visit.** A renter rates a completed viewing once. Changing it is not allowed, which keeps the record honest.
7. **Renters cannot cancel a completed viewing**, and the team's reason for cancelling is kept on the record.
8. **A live listing edited by its owner is hidden** until the team approves it again (from Stage 3). Photo changes count as edits.

---

## 4. Security and privacy

- **Landlords can only act on their own homes.** Responding to a viewing or seeing an application for another landlord's home returns 404, so the existence of other listings is not revealed.
- **Team-only data stays with the team.** Renter contact details appear only in the team's viewings queue, behind the viewing-management permission.
- **Viewing permissions are separate.** Coordinators and operations managers schedule viewings (`viewing:manage`). Landlords respond only to proposals for their homes (`viewing:respond`). Renters request and give feedback through their own permission.
- **Each action is audited** with the actor, the status change, and whether a note was given. The note text itself is not written to the audit log.

---

## 5. Verification

| Check                      | Result                                                      |
| -------------------------- | ----------------------------------------------------------- |
| API unit tests             | 58 pass (includes 10 new viewing-rule tests).               |
| API end-to-end tests       | 134 pass (auth 39, properties 43, renters 33, viewings 19). |
| Type check and lint        | Clean.                                                      |
| Web type check (`vue-tsc`) | 0 errors.                                                   |
| Web production build       | See the final message for this stage.                       |

**Not verified:**

- **Clicking through the landlord and team screens in a browser.** Every endpoint is covered by tests and every page type-checks, but I have not signed in as a landlord or staff member and used the screens.
- **The date and time pickers in each browser.** They rely on the browser's built-in controls.

---

## 6. Not built yet

- **Reminders** for viewings and application deadlines (Stage 13).
- **Notifications** when a viewing time is proposed or an application changes (Stage 13). Users currently check their dashboards.
- **Landlord availability calendar.** Landlords answer each proposal; they do not set recurring availability.
- **Staff screens for enquiries, applications and documents.** The endpoints exist (Stage 5); the screens belong to the full admin dashboard (Stage 14).
- **Agreement and negotiation** (Stage 7). Acceptance of an application is recorded, but no agreement follows yet.
- **Renter-facing messages from the landlord.** Landlords and renters cannot message each other directly; the team mediates (brief section 5.2).
- **Editing a live listing without hiding it.** Ops managers can edit without hiding; landlords cannot.

---

## 7. Files

**Backend**

- Schema and migration: `services/api/prisma/schema.prisma` (`ViewingAppointment`, `ViewingStatus`), `prisma/migrations/*_viewings/`.
- Rules: `services/api/src/viewings/viewing.rules.ts` and `viewing.rules.spec.ts`.
- Service: `services/api/src/viewings/viewings.service.ts`.
- HTTP: `services/api/src/viewings/viewings.controllers.ts` (renter, landlord and team controllers), `dto/viewing.dto.ts`, `viewings.module.ts`.
- Landlord applications: `services/api/src/renters/activity.service.ts` (`forLandlord`) exposed through `services/api/src/landlords/landlord-applications.controller.ts`.
- Permissions: `viewing:manage` and `viewing:respond` in `common/access-control.ts`.
- Tests: `services/api/test/viewings.e2e.ts`.

**Web**

- Layouts: `apps/web/layouts/landlord.vue`, `apps/web/layouts/staff.vue`.
- Landlord pages: `apps/web/pages/landlord/` (overview, listings, new listing, listing editor, viewings, applications).
- Team pages: `apps/web/pages/staff/` (overview, listing review, viewings).
- Renter viewing pages: `apps/web/pages/dashboard/viewings.vue`, and the request form in `components/RenterActions.vue`.
- Shared form: `apps/web/components/ListingForm.vue`.

---

## 8. Changes to earlier stages

- **Permissions:** two new permissions. Coordinators and operations managers get `viewing:manage`; landlords get `viewing:respond`.
- **Listing page:** the "coming soon" viewing box was replaced by the real request form.
- **Header:** the account button now goes to the right area for each role (landlord, team, renter).
- **Renter menu:** a Viewings item was added.
- **Landlord module:** now imports the renter and viewing modules, for the applications summary and viewing responses.
