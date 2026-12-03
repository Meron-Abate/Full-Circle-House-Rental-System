# Stage 3: Property Management

**Status:** Implemented and tested locally. Awaiting review before Stage 4.
**Date:** 2026-12-02
**Written for:** engineers building the public site (Stage 4) and the admin dashboard (Stage 14), and the product owner reviewing listing rules.

---

## 1. What was implemented

| Area           | Result                                                                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listings       | Create, edit, availability, and a reference number per listing (`PR-000001`).                                                                                                                   |
| Lifecycle      | `DRAFT → SUBMITTED → IN_VERIFICATION → APPROVED`, with changes requested, rejection, suspension and restore. Enforced by a transition table and by the database.                                |
| Verification   | Five-point checklist required before approval. Every decision is logged with actor, checklist and notes.                                                                                        |
| Publication    | Only `APPROVED` listings are public, by id or reference.                                                                                                                                        |
| Search         | Filters: city, neighbourhood, price range, type, bedrooms, bathrooms, furnishing, water, electricity, internet, parking, amenities, available-only. Sorts: price, newest, relevance. Paginated. |
| Media          | Photos (JPEG, PNG, WebP up to 8 MB) and videos (MP4 up to 200 MB). Validated by file content, stored outside the web root, and served only after an access check.                               |
| Amenities      | 14-item catalogue, seeded and public.                                                                                                                                                           |
| Price history  | Recorded whenever rent or advance changes.                                                                                                                                                      |
| Concurrency    | Every edit and transition carries a version number. A stale version gets 409, so two editors cannot silently overwrite each other.                                                              |
| Access control | Landlords see and change only their own listings. Other users get 404, not 403, so listing existence is not revealed.                                                                           |
| Tests          | 37 unit tests (was 18) and 82 end-to-end tests (39 auth, 43 property). All pass.                                                                                                                |

---

## 2. Endpoints

All under `/api/v1`. Full schemas are in Swagger at `/api/docs`.

**Public**

- `GET /properties` — search approved listings
- `GET /properties/:idOrRef` — one approved listing, by UUID or `PR-` reference
- `GET /properties/:id/media/:mediaId` — stream a photo or video (approved listings only, or the owner or staff)
- `GET /amenities`

**Landlord** (`property:own`)

- `POST /properties` — create a draft
- `GET /properties/mine` — own listings, filter by status
- `POST /properties/:id/submit` — send for review (checks completeness)

**Owner or moderator**

- `PATCH /properties/:id` — edit content (version required)
- `PATCH /properties/:id/availability` — mark available or not, and the available-from date
- `POST /properties/:id/media` — upload (multipart field `file`)
- `DELETE /properties/:id/media/:mediaId`
- `GET /properties/:id/history` — verification log

**Verifier** (`property:review`)

- `GET /properties/queue` — review queue, oldest first
- `POST /properties/:id/review/start`
- `POST /properties/:id/review/approve` — checklist required
- `POST /properties/:id/review/request-changes` — notes required (10+ characters)
- `POST /properties/:id/review/reject` — notes required

**Operations manager** (`property:moderate`)

- `POST /properties/:id/suspend` and `POST /properties/:id/restore` — reason required

---

## 3. Lifecycle

```
DRAFT ──submit──▶ SUBMITTED ──start review──▶ IN_VERIFICATION
                                              ├─ approve ──────────▶ APPROVED
                                              ├─ request changes ──▶ CHANGES_REQUESTED ──submit──▶ SUBMITTED
                                              └─ reject ───────────▶ REJECTED
APPROVED ──suspend (ops)──▶ SUSPENDED ──restore (ops)──▶ APPROVED
APPROVED ──owner edits or changes photos──▶ SUBMITTED  (hidden until approved again)
```

Each transition runs in one database transaction: the status change, the version increment and the log entry commit together, or not at all. The status change is also guarded by the status it started from, so two reviewers cannot both move the same listing.

---

## 4. Decisions to review

These are my proposals. The brief does not define them, so please confirm or change them.

1. **Verification checklist.** Approval needs all five ticked: ownership documents checked, site visit completed, photos match the property, price checked, utilities confirmed. Defined in `property.rules.ts`.
2. **Minimum to submit.** A title, a description, a rent above zero, a location with coordinates, and at least one photo. Only the photo count is a rule of mine; the rest follow from the brief's required fields.
3. **Live edits go back to review.** If an owner edits an approved listing, it is hidden until re-approved. Photo changes count as edits. Ops managers can edit a live listing without hiding it.
4. **"Relevance" sort.** Without free-text search, relevance means recently verified listings first. This needs a real definition before Stage 4 search.
5. **Property types.** Apartment, house, villa, compound, room, studio. The list is a proposal.
6. **Advance payment.** Stored as one amount in santim. The brief says "required advance payment" without saying whether it is months of rent or a fixed sum. The field records the amount; the meaning needs confirming.
7. **Money.** Stored as integer santim, input as a decimal string (`"15000.50"`). No floating-point values touch prices.
8. **Media limits.** 40 photos and 2 videos per listing, 8 MB per photo, 200 MB per video. These are technical safeguards, not business policy. Change them in `shared/media/file-signature.ts`.
9. **Coordinates are plain latitude and longitude.** PostGIS radius search and map queries come with Stage 4 (location maps) and Stage 5 (neighbourhood intelligence).

---

## 5. Security and integrity

- **Uploads are checked by content.** The first bytes must match a JPEG, PNG, WebP or MP4 signature. The client's file name and declared type are ignored. Files are stored under generated names. A rejected upload is deleted from the staging folder.
- **No path traversal.** Storage keys are resolved under the storage root, and anything that escapes it is refused.
- **Unapproved media is not reachable by URL.** The stream endpoint runs the same visibility check as the listing.
- **Owners cannot touch other owners' listings,** even by guessing ids (404 response).
- **Clients cannot set status** on create or edit; status changes only through the workflow.
- **Error responses carry structured details.** For example, a rejected approval returns `details.missing` listing the unchecked items. The error envelope gained a `details` field for this.
- **Read-only reference numbers** come from a database sequence, so they cannot collide.

---

## 6. Limits and what is not built

- **Video streaming has no byte-range support.** Browsers can play the video, but seeking may be slow or fail. Add range requests before the public site launches (Stage 4).
- **No image processing.** Photos are stored as uploaded: no resizing, thumbnails or EXIF stripping. Stripping location metadata from photos matters for privacy and should come before launch.
- **Local disk storage.** `MEDIA_STORAGE_DIR` (default `./storage`) must be backed up. Stage 17 moves media to object storage behind the same service.
- **No malware scanning** of uploads.
- **No geographic search yet** (see decision 9).
- **Notifications** for submissions, approvals and rejections arrive in Stage 13. Until then, owners learn of decisions only by checking their listings.
- **Staff queue has no assignment.** Any verifier can start any submitted listing. Assignment and SLAs come with the admin dashboard (Stage 14).
- **Amenities are a fixed catalogue.** Admins cannot add amenities yet.

---

## 7. Files

- Schema and migration: `services/api/prisma/schema.prisma`, `prisma/migrations/*_properties/` (includes the reference sequence).
- Rules: `services/api/src/properties/property.rules.ts` (lifecycle, checklist, submit completeness), `money.ts`.
- Service: `services/api/src/properties/properties.service.ts` (listings, workflow), `property-media.service.ts` (uploads and streaming).
- HTTP: `services/api/src/properties/properties.controller.ts`, `amenities.controller.ts`, `dto/property.dto.ts`, `properties.module.ts`.
- Media: `services/api/src/shared/media/` (file-signature detection, storage service).
- Session resolution (shared by guard and optional-auth routes): `services/api/src/auth/session-user.service.ts`.
- Permissions: `property:own`, `property:review`, `property:moderate` in `services/api/src/common/access-control.ts`.
- Tests: `services/api/src/properties/property.rules.spec.ts`, `services/api/src/shared/media/*.spec.ts`, `services/api/test/properties.e2e.ts`.

---

## 8. Changes to earlier stages

- **Error envelope** gained an optional `details` field for structured errors.
- **Session lookup** moved out of the global guard into `SessionUserService`, so public routes can recognise a signed-in owner without duplicating the checks.
- **Test script** `npm run test:e2e` now runs both the auth and property suites.
- **Environment** gained `MEDIA_STORAGE_DIR`. Uploaded media lives under `services/api/storage/`, which is gitignored.
