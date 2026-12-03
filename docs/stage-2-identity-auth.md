# Stage 2 — Database, Identity and Authentication

**Status:** Implemented and tested locally. Awaiting review before Stage 3.
**Date:** 2026-12-02
**Written for:** engineers building Stages 3–16, and the product owner reviewing scope.

---

## 1. What was implemented

| Area                  | Result                                                                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema                | Identity tables: `User`, `Role`, `Permission`, `RolePermission`, `UserRole`, `UserSession`, `UserVerification`, `LandlordProfile`, `RenterProfile`, `AuditLog`. Migration `identity` applied. |
| Registration          | Renter or landlord self-registration. Ethiopian mobile phone numbers (`+2519…` / `+2517…`). Creates the matching profile.                                                                     |
| Sign-in               | Email and password. Generic error for unknown email or wrong password. Suspended accounts refused.                                                                                            |
| Sessions              | Short-lived access token (JWT, 15 min) and rotating refresh token (30 days). Logout ends the session immediately.                                                                             |
| Email verification    | 6-digit code, 30-minute expiry, 5 attempts per code, single use. Resend limited to 5 per hour.                                                                                                |
| Password reset        | Request returns the same message whether or not the email exists. Code expires in 15 minutes. Successful reset ends all sessions.                                                             |
| Roles and permissions | Permission catalog and 8 roles, seeded idempotently. Permissions checked per request.                                                                                                         |
| Staff accounts        | Created by a Super Administrator only. Staff roles cannot be self-assigned.                                                                                                                   |
| Admin                 | List and search users (paginated), suspend or reactivate, change staff roles, list roles, read the audit log.                                                                                 |
| Profiles              | `/users/me`, `/landlords/me`, `/renters/me`.                                                                                                                                                  |
| Audit                 | Registrations, sign-ins (success and failure), password resets, verification, staff creation, status and role changes.                                                                        |
| Rate limiting         | Per email and IP for sign-in (10 failures per 15 min). Per email for password-reset requests. Stored in Redis, keys hashed.                                                                   |
| Tests                 | 18 unit tests and 39 end-to-end HTTP tests. Both pass.                                                                                                                                        |

---

## 2. Endpoints

All under `/api/v1`. Full request and response schemas are in Swagger at `/api/docs`.

**Public**

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/password/forgot`
- `POST /auth/password/reset`

**Signed in (any status, including unverified)**

- `GET /auth/me`
- `POST /auth/verify-email`
- `POST /auth/resend-verification`

**Signed in and verified by permission**

- `GET /users/me`, `PATCH /users/me`
- `GET /landlords/me`, `PATCH /landlords/me` (`landlord:profile`)
- `GET /renters/me`, `PATCH /renters/me` (`renter:profile`)

**Admin**

- `GET /admin/users` (`user:read`)
- `POST /admin/staff` (`staff:manage`)
- `PATCH /admin/users/:id/status` (`user:manage`)
- `PATCH /admin/users/:id/roles` (`staff:manage`)
- `GET /admin/roles` (`role:read`)
- `GET /admin/audit-logs` (`audit:read`)

Development only (not registered when `NODE_ENV=production`): `/system/ping` queue round trip.

---

## 3. Roles and permissions

| Role                  | Who                           | Permissions in Stage 2                                      |
| --------------------- | ----------------------------- | ----------------------------------------------------------- |
| `SUPER_ADMIN`         | Platform owner                | All                                                         |
| `OPS_MANAGER`         | Operations                    | `user:read`, `role:read`, `audit:read`                      |
| `VERIFIER`            | Listing and user verification | `user:read` (listing permissions in Stage 3)                |
| `VIEWING_COORDINATOR` | Viewings                      | `user:read` (viewing permissions in Stage 6)                |
| `MOVING_COORDINATOR`  | Moving                        | `user:read` (moving permissions in Stage 9)                 |
| `FINANCE`             | Finance                       | `user:read`, `audit:read` (payment permissions in Stage 11) |
| `LANDLORD`            | Self-registered               | `landlord:profile`                                          |
| `RENTER`              | Self-registered               | `renter:profile`                                            |

The catalog is in `services/api/src/common/access-control.ts`. Changing it and running `npm run db:seed` syncs the database.

---

## 4. Security measures

- **Passwords:** scrypt (N=16384, r=8, p=1) with a random 16-byte salt per password. Policy: 10–128 characters, at least one letter and one digit.
- **Timing:** sign-in runs a password comparison even for unknown emails, so response time does not reveal which emails exist.
- **Enumeration:** password-reset response is identical for known and unknown emails.
- **Tokens:** refresh tokens are 256-bit random values. Only their SHA-256 hash is stored.
- **Refresh reuse:** presenting a used refresh token revokes every session for that user and writes an audit entry.
- **Access token:** checked on every request against its session and the user's current status and permissions. A suspension, logout or role change takes effect immediately, not when the token expires.
- **Verification codes:** stored as HMAC-SHA256 keyed with the JWT secret. Attempts are counted before comparison.
- **Logs:** authorization headers, cookies, passwords and refresh tokens are redacted.
- **Validation:** unknown request fields are rejected (`forbidNonWhitelisted`). Responses never include password hashes.
- **Startup checks:** the API refuses to start with a JWT secret shorter than 32 characters, or with `NOTIFICATION_TRANSPORT=log` or `memory` in production.

---

## 5. Technical decisions

1. **Own HS256 JWT implementation** on `node:crypto` (about 50 lines), instead of a library. Scope is sign and verify with expiry and issuer checks. Avoids a dependency that changes often.
2. **scrypt instead of argon2.** Built into Node, so no native build step in Docker. Parameters are encoded in each hash, so they can be raised later without breaking existing passwords.
3. **Tests run through `ts-node` (transpile-only), not `tsx`.** `tsx` does not emit decorator metadata, so Nest cannot inject constructor dependencies under it. The unit tests (no DI) still run under `tsx`.
4. **Refresh tokens are returned in the JSON body.** The brief suggests httpOnly cookies for the web app. That choice should be made when the web UI exists (Stage 4), because it depends on how the frontend and API are hosted together.
5. **Code delivery is behind one service** (`NotificationService`) with three transports. Stage 13 adds real email and SMS providers behind the same method.
6. **Production uses `NOTIFICATION_TRANSPORT=disabled`.** Codes are generated and stored but not sent, so email verification and password reset **do not reach users in production until Stage 13.** This is enforced at startup.
7. **First Super Administrator is created from environment variables** by `npm run db:seed`, only if no Super Administrator exists. Staff passwords are set by an administrator and should be changed on first use (not yet enforced; see section 7).
8. **Permissions are read on every request** (one query for the session, one for the user with roles and permissions). This costs a few database queries per request and is acceptable at this scale. Cache it when measured necessary.
9. **Rate limits are fixed windows in Redis** keyed by a hash of the email and IP. Simple and enough for one API instance; revisit for horizontal scaling.
10. **Audit writes are synchronous** inside the request. If the audit write fails, the operation fails, so no sensitive change goes unrecorded.

---

## 6. Test results

```
Unit (services/api, node:test):          18 pass, 0 fail
End-to-end (test/auth.e2e.ts, 39 tests): 39 pass, 0 fail
verify:stack (API → Redis → worker):      3/3 pass
```

The end-to-end suite runs the real HTTP pipeline (guards, validation, error filter) against the `hrp_test` database. It migrates and seeds that database on each run. Codes are read from an in-memory outbox.

To run it locally, create the test database once:

```bash
docker exec hrp-postgres psql -U hrp -d hrp_dev -c "CREATE DATABASE hrp_test;"
npm run test:e2e
```

---

## 7. Not yet built (deliberate)

- **Email and SMS delivery** — Stage 13. Until then, codes can only be read by developers (`log`) or tests (`memory`).
- **Login, registration and password pages in the web app** — the public site is Stage 4. Until then, use Swagger at `/api/v1/docs` to try the endpoints.
- **Forced password change** for staff accounts on first sign-in, and a "change password" endpoint for signed-in users.
- **Two-factor authentication for staff** (brief FR-005, later stage).
- **Database-level append-only audit log.** Currently enforced by the application only. The brief asks for a restricted database role; that comes with the deployment work in Stage 17.
- **Document uploads** (`UserDocument`, identity verification) — Stage 5, with renter documents.
- **Refresh tokens in httpOnly cookies** — decide with the web app (see decision 4).
- **Landline phone numbers** — only Ethiopian mobile numbers are accepted for now.
- **Account lockout after repeated failures** — rate limiting slows attackers but does not lock the account. Revisit once notifications exist.

---

## 8. Files

Schema and migration: `services/api/prisma/schema.prisma`, `services/api/prisma/migrations/*_identity/`.

Auth: `services/api/src/auth/` (service, controller, DTOs, guards, module).

Shared: `services/api/src/shared/crypto/` (passwords, tokens, JWT), `shared/rate-limit/`, `shared/notifications/`, `shared/audit/`, `shared/redis/`, `shared/pagination/`, `shared/shared.module.ts`.

Access control: `services/api/src/common/access-control.ts` (catalog), `common/decorators/access.decorators.ts`, `common/types/authenticated-user.ts`.

Feature modules: `services/api/src/users/`, `landlords/`, `renters/`, `admin/`.

Seed: `services/api/src/seed/seed.ts` (logic, idempotent), `run.ts` (CLI, `npm run db:seed`).

Tests: `services/api/src/shared/crypto/crypto.spec.ts`, `services/api/src/config/env.validation.spec.ts`, `services/api/src/common/filters/all-exceptions.filter.spec.ts`, `services/api/test/auth.e2e.ts`.

Configuration: `.env.example` (new `JWT_SECRET`, token lifetimes, rate limits, `NOTIFICATION_TRANSPORT`, bootstrap admin).

---

## 9. Changes you should know about

- The bootstrap admin password in the example and local `.env` (`ChangeMe-Local-2026`) is for local development only. Change it before any shared environment.
- `.env` contains a generated `JWT_SECRET`. Each environment needs its own. Never reuse the local one.
