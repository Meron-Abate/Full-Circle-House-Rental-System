# Stage 7: Negotiation, Rental Agreement, Signing, Payments and Handover

**Status:** Built and tested locally. Awaiting review before Stage 8.
**Date:** 2026-12-03
**Written for:** the product owner (the agreement process and the points that need a lawyer), and engineers building the inspection module (Stage 8), payments (Stage 11) and notifications (Stage 13).

> **Legal review required.** The agreement text is a template. It is marked "Draft for review" on every document and must not be signed until a lawyer has reviewed the clauses and the signing method (Stage 0 risk TR-2, open question BR-A1).

---

## 1. What was built

**Negotiation.** An application that the team has accepted opens a negotiation thread shared by the renter, the landlord and the team. Parties can post messages and make offers on rent, advance and lease length. The other party accepts or declines an offer. Names are shown by first name only, and contact details are never shown in the thread.

**Agreement.** The team prepares an agreement from the accepted offer and the listing. The team completes the terms, and every change creates a numbered version with a reason. The team submits the terms for review. Both parties approve the same version. Then the landlord, the renter and the company each sign with a typed name, and the signed copy can be attached as a file.

**Payments.** The team records advance and rent payments with the method, date and receipt reference. Duplicate receipts are refused. The advance balance is shown after each payment.

**Handover.** The team records the handover: the date, keys handed over, meter readings and notes. The landlord and the renter each confirm it. When both have confirmed, the agreement becomes **active**.

**Screens.**
- Renter: the negotiation, agreement and handover are on the application page in the renter portal.
- Landlord: a negotiation page per application, linked from the applications list.
- Team: an accepted-applications list, and a page per application with the full set of controls.

---

## 2. Agreement lifecycle

```
DRAFTING ──team submits for review──▶ UNDER_REVIEW ──both approve the same version──▶ SIGNING
    ▲                                       │                                              │
    └──── any terms change (team) ──────────┴──────────────────────────────────────────────┘

SIGNING ──landlord, renter and company have signed the same version──▶ SIGNED
SIGNED ──landlord and renter both confirm the handover──▶ ACTIVE
DRAFTING / UNDER_REVIEW / SIGNING ──team cancels, with a reason──▶ CANCELLED
```

- **Terms are fixed once signed.** After SIGNED, changes are refused. Changing the terms before signing sends the agreement back to drafting, and clears all approvals and signatures, so nobody signs terms they did not approve.
- **Versions.** Every change creates a version with its reason. The full text of each version is kept, so the agreement that was signed can always be reproduced.
- **Approval and signature are tied to a version.** A signature on version 2 does not count for version 3.

---

## 3. Decisions to review

These are proposals. Several need a lawyer or the business to confirm.

1. **Manual signing only.** Signatures are a typed full name, which must match the signer's account name exactly, plus the signed printed copy attached as a file. Electronic signature is not used, as the brief requires (validation of Ethiopian legal requirements first). A typed name is an audit trail, not a legally recognised signature until a lawyer confirms it is enough.
2. **The company signs too.** The company's authorised representative signs as a third party. Whether the company should be a party, an agent or a witness is open (BR-A3). The template currently names it as "facilitated by" and gives it a signing line.
3. **Offers and who may accept them.** An offer must be accepted by the other side. Offers from the team can be accepted by either the landlord or the renter. The team never accepts its own offers. Accepting an offer after the agreement exists changes the terms and creates a new version.
4. **Negotiation opens only once the application is accepted.** This keeps the order from the brief: application review, then negotiation, then agreement.
5. **One live agreement per application.** An agreement cannot be cancelled once signed. Cancellation before signing needs a reason.
6. **Advance tracking, not collection.** The company records advance payments that the parties have made. It does not hold money (brief section 5.13). The advance balance is the agreed advance less recorded payments, never negative.
7. **Duplicate receipts.** A payment with the same method and receipt reference as an existing one is refused.
8. **Terms the template leaves open.** Lease length, start date, payment terms, responsibilities and termination are entered by the team and agreed by both parties. The template does not invent them. It has no default values for these.
9. **Handover activates the agreement.** Both confirmations are required. Stage 8 adds the detailed room-by-room inspection and its signed report.
10. **Documents are served as HTML** with a sandbox security policy, so the document cannot run scripts or load external content. PDF export is not built yet (see section 6).

---

## 4. Security and privacy

- **Only the parties and the team** can read an agreement, its versions, payments or attachments. Anyone else gets 404.
- **Renters and landlords see each other by first name** in the agreement and negotiation. The renter sees their own full name; the landlord sees the renter's first name only (the same rule as Stage 6). The team sees full names and contact details.
- **Payment references are visible to the team only.** The parties see the amount, date and method.
- **Attachments are private.** They are stored outside any public folder and served only through the authenticated endpoint. Only PDF and image files are accepted, checked by content.
- **Every change is audited** with the actor, the agreement, and the action. Message text and terms text are not written to the audit log.
- **Concurrent changes are guarded.** A status change only applies if the agreement is still in the status the user saw, so two people cannot both move it on.

---

## 5. Verification

| Check | Result |
|---|---|
| API unit tests | 68 pass (includes 10 new agreement-rule tests). |
| API end-to-end tests | 157 pass (auth 39, properties 43, renters 33, viewings 19, agreements 23). |
| Type check and lint | Clean. |
| Web type check (`vue-tsc`) | 0 errors. |
| Web production build | See the final message for this stage. |

**Not verified:**
- **Walking through the agreement screens in a browser,** signing included. Every endpoint is tested end to end, but the panel has not been clicked through in a real browser.
- **Document appearance** when printed or viewed in each browser.

---

## 6. Not built yet

- **PDF export** of the agreement. The document is HTML today; PDF needs a rendering step (Stage 7 follow-up).
- **Lawyer-approved clause wording.** The template is a placeholder until reviewed (BR-A1).
- **Electronic signature.** Deferred until the legal requirements are validated.
- **Notifications** when an offer arrives, an approval is needed, or an agreement is signed (Stage 13).
- **Advance and rent reminders and overdue tracking** (Stage 11).
- **Lease renewal and move-out** (Stage 12 and later).
- **Special conditions field.** The database has it; the template and screens do not use it yet.
- **Deposit rules** (BR-A2): the advance is one amount; whether it is a deposit, prepaid rent, or both is still open.

---

## 7. Files

**Backend**
- Schema and migrations: `services/api/prisma/schema.prisma` (`NegotiationEntry`, `RentalAgreement`, `AgreementTerms`, `AgreementVersion`, `AgreementApproval`, `AgreementSignature`, `AgreementAttachment`, `RentalPaymentRecord`, `PropertyHandover`), `prisma/migrations/*_agreements/` and `*_agreement_sequence/`.
- Rules: `services/api/src/agreements/agreement.rules.ts` (status transitions, terms completeness, offer rules, approval and signature gates, advance balance, document rendering) and `agreement.rules.spec.ts`.
- Service: `services/api/src/agreements/agreements.service.ts`.
- HTTP: `services/api/src/agreements/agreements.controllers.ts` (negotiation and agreement endpoints), `dto/agreement.dto.ts`, `agreements.module.ts`.
- Permissions: `agreement:manage`, `agreement:participate`, `payment:record` in `common/access-control.ts`.
- Tests: `services/api/test/agreements.e2e.ts`.

**Web**
- Shared panel: `apps/web/components/AgreementPanel.vue` (negotiation, agreement, and team controls).
- Renter: the panel on `pages/dashboard/applications/[id].vue`.
- Landlord: `pages/landlord/negotiations/[applicationId].vue`, linked from `pages/landlord/applications.vue`.
- Team: `pages/staff/agreements/index.vue` and `pages/staff/agreements/[applicationId].vue`, with an Agreements item in the team menu.

---

## 8. Changes to earlier stages

- **Permissions:** three new permissions. Landlords and renters get `agreement:participate`. Operations managers get `agreement:manage` and `payment:record`. Finance gets `payment:record`.
- **Private storage:** the folder used for private files is now a parameter, so agreement attachments share the same safe storage as renter documents.
- **Negotiation response:** now includes the agreement's reference and status, so the screens can find the agreement from the application.
- **Landlord applications page:** each application links to its negotiation.
- **Team menu:** an Agreements item was added.
