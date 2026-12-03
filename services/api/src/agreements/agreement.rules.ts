/**
 * Rental agreement rules (Stage 7). Pure functions, no framework code.
 *
 *   DRAFTING ──submit for review──▶ UNDER_REVIEW ──both approve the same version──▶ SIGNING
 *       ▲                              │                                               │
 *       └──terms change (any stage)────┴───────────────────────────────────────────────┘
 *
 *   SIGNING ──landlord, renter and company have signed the same version──▶ SIGNED
 *   SIGNED ──handover confirmed by landlord and renter──▶ ACTIVE
 *   DRAFTING / UNDER_REVIEW / SIGNING ──cancel (team)──▶ CANCELLED
 *
 * The agreement document is the final text. Its wording is a template awaiting legal review
 * (Stage 0 risk TR-2, open question BR-A1); the document says so.
 */

export type AgreementStatus = 'DRAFTING' | 'UNDER_REVIEW' | 'SIGNING' | 'SIGNED' | 'ACTIVE' | 'CANCELLED';
export type AgreementAction = 'SUBMIT' | 'REOPEN' | 'FULLY_APPROVED' | 'FULLY_SIGNED' | 'ACTIVATE' | 'CANCEL';
export type PartyRole = 'LANDLORD' | 'RENTER' | 'COMPANY';

const RULES: Record<AgreementAction, { from: AgreementStatus[]; to: AgreementStatus }> = {
  SUBMIT: { from: ['DRAFTING'], to: 'UNDER_REVIEW' },
  REOPEN: { from: ['UNDER_REVIEW', 'SIGNING'], to: 'DRAFTING' },
  FULLY_APPROVED: { from: ['UNDER_REVIEW'], to: 'SIGNING' },
  FULLY_SIGNED: { from: ['SIGNING'], to: 'SIGNED' },
  ACTIVATE: { from: ['SIGNED'], to: 'ACTIVE' },
  CANCEL: { from: ['DRAFTING', 'UNDER_REVIEW', 'SIGNING'], to: 'CANCELLED' },
};

export function nextAgreementStatus(action: AgreementAction, from: AgreementStatus): AgreementStatus | null {
  return RULES[action].from.includes(from) ? RULES[action].to : null;
}

/** Terms can be edited only before the agreement is signed. */
export function termsEditable(status: AgreementStatus): boolean {
  return status === 'DRAFTING' || status === 'UNDER_REVIEW' || status === 'SIGNING';
}

export interface TermsInput {
  monthlyRentMinor: number;
  advanceMinor: number;
  leaseMonths: number | null;
  startDate: Date | null;
  paymentTerms: string | null;
  responsibilities: string | null;
  terminationTerms: string | null;
}

export function missingTerms(t: TermsInput): string[] {
  const missing: string[] = [];
  if (!(t.monthlyRentMinor > 0)) missing.push('monthly rent');
  if (!(t.advanceMinor >= 0)) missing.push('advance payment');
  if (t.leaseMonths === null || t.leaseMonths < 1 || t.leaseMonths > 60)
    missing.push('lease length (1–60 months)');
  if (!t.startDate) missing.push('start date');
  if (!t.paymentTerms?.trim()) missing.push('payment terms');
  if (!t.responsibilities?.trim()) missing.push('responsibilities');
  if (!t.terminationTerms?.trim()) missing.push('termination terms');
  return missing;
}

/** Who may accept or reject an offer, given who made it. The team never accepts its own offers. */
export function canRespondToOffer(
  authorRole: 'RENTER' | 'LANDLORD' | 'TEAM',
  responderRole: 'RENTER' | 'LANDLORD' | 'TEAM',
): boolean {
  if (responderRole === 'TEAM') return false;
  if (authorRole === 'TEAM') return true;
  return authorRole !== responderRole;
}

export function fullyApproved(approvedRoles: string[]): boolean {
  return approvedRoles.includes('LANDLORD') && approvedRoles.includes('RENTER');
}

export function fullySigned(signedRoles: PartyRole[]): boolean {
  return (['LANDLORD', 'RENTER', 'COMPANY'] as PartyRole[]).every((r) => signedRoles.includes(r));
}

/** Remaining amount of the advance after recorded payments. Never negative. */
export function advanceOutstanding(advanceMinor: number, paidMinors: number[]): number {
  const paid = paidMinors.reduce((a, b) => a + b, 0);
  return Math.max(0, advanceMinor - paid);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const etb = (minor: number) => `ETB ${(minor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export interface AgreementDocumentInput {
  reference: string;
  version: number;
  generatedOn: string;
  propertyReference: string;
  propertyTitle: string;
  propertyAddress: string;
  landlordName: string;
  renterName: string;
  terms: TermsInput;
}

/**
 * Renders the agreement as a self-contained HTML page. Every user-entered value is escaped.
 * The clause wording is a template and the heading marks it as pending legal review.
 */
export function renderAgreementHtml(d: AgreementDocumentInput): string {
  const e = escapeHtml;
  const t = d.terms;
  const start = t.startDate ? t.startDate.toISOString().slice(0, 10) : '—';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Rental agreement ${e(d.reference)} (version ${d.version})</title>
<style>
body { font-family: Georgia, serif; color: #1c1917; max-width: 760px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }
h1 { font-size: 26px; margin-bottom: 4px; }
h2 { font-size: 17px; margin-top: 28px; border-bottom: 1px solid #e7e5e4; padding-bottom: 4px; }
.notice { background: #fef3c7; border: 1px solid #f59e0b; padding: 10px 14px; font-size: 13px; border-radius: 6px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
td { padding: 6px 4px; vertical-align: top; border-bottom: 1px solid #f5f5f4; }
td:first-child { width: 36%; color: #57534e; }
.sig { margin-top: 36px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; font-size: 13px; }
.sig div { border-top: 1px solid #1c1917; padding-top: 6px; }
@media print { .notice { border-color: #999; } body { margin: 0; } }
</style>
</head>
<body>
<p class="notice"><strong>Draft for review.</strong> The clause wording in this document has not yet been reviewed by a lawyer. It must not be signed until that review is complete.</p>
<h1>Rental agreement</h1>
<p>Reference <strong>${e(d.reference)}</strong> · version ${d.version} · generated ${e(d.generatedOn)}</p>

<h2>Parties</h2>
<table>
<tr><td>Landlord</td><td>${e(d.landlordName)}</td></tr>
<tr><td>Renter</td><td>${e(d.renterName)}</td></tr>
<tr><td>Facilitated by</td><td>Home Rental (the company)</td></tr>
</table>

<h2>The property</h2>
<table>
<tr><td>Reference</td><td>${e(d.propertyReference)}</td></tr>
<tr><td>Title</td><td>${e(d.propertyTitle)}</td></tr>
<tr><td>Address</td><td>${e(d.propertyAddress)}</td></tr>
</table>

<h2>Agreed terms</h2>
<table>
<tr><td>Monthly rent</td><td>${etb(t.monthlyRentMinor)}</td></tr>
<tr><td>Advance payment</td><td>${etb(t.advanceMinor)}</td></tr>
<tr><td>Lease length</td><td>${t.leaseMonths ?? '—'} month(s)</td></tr>
<tr><td>Start date</td><td>${e(start)}</td></tr>
</table>

<h2>Payment terms</h2>
<p>${e(t.paymentTerms ?? '')}</p>

<h2>Responsibilities</h2>
<p>${e(t.responsibilities ?? '')}</p>

<h2>Termination</h2>
<p>${e(t.terminationTerms ?? '')}</p>

<h2>Signatures</h2>
<p>By signing below, each party confirms that they have read this version of the agreement and agree to its terms. Rent is paid directly to the landlord; company fees are separate.</p>
<div class="sig">
<div>Landlord<br>${e(d.landlordName)}</div>
<div>Renter<br>${e(d.renterName)}</div>
<div>For Home Rental<br>Authorised representative</div>
</div>
</body>
</html>`;
}
