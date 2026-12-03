/**
 * Pure business rules for property listings. No database or framework code here,
 * so every rule can be unit-tested directly.
 *
 * Lifecycle (Stage 3):
 *
 *   DRAFT ──submit──▶ SUBMITTED ──start review──▶ IN_VERIFICATION
 *                                                   │  ├─ approve ─────────▶ APPROVED
 *                                                   │  ├─ request changes ─▶ CHANGES_REQUESTED ──submit──▶ SUBMITTED
 *                                                   │  └─ reject ──────────▶ REJECTED
 *   APPROVED ──suspend (ops)──▶ SUSPENDED ──restore (ops)──▶ APPROVED
 *   APPROVED ──landlord edits──▶ SUBMITTED   (a changed live listing is hidden until re-approved)
 *
 * Only APPROVED listings are visible to the public.
 */

export type PropertyStatus =
  'DRAFT' | 'SUBMITTED' | 'IN_VERIFICATION' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type TransitionAction =
  | 'SUBMIT'
  | 'START_REVIEW'
  | 'APPROVE'
  | 'REQUEST_CHANGES'
  | 'REJECT'
  | 'SUSPEND'
  | 'RESTORE'
  | 'LANDLORD_EDIT_LIVE';

const TRANSITIONS: Record<TransitionAction, { from: PropertyStatus[]; to: PropertyStatus }> = {
  SUBMIT: { from: ['DRAFT', 'CHANGES_REQUESTED'], to: 'SUBMITTED' },
  START_REVIEW: { from: ['SUBMITTED'], to: 'IN_VERIFICATION' },
  APPROVE: { from: ['IN_VERIFICATION'], to: 'APPROVED' },
  REQUEST_CHANGES: { from: ['IN_VERIFICATION'], to: 'CHANGES_REQUESTED' },
  REJECT: { from: ['IN_VERIFICATION'], to: 'REJECTED' },
  SUSPEND: { from: ['APPROVED'], to: 'SUSPENDED' },
  RESTORE: { from: ['SUSPENDED'], to: 'APPROVED' },
  LANDLORD_EDIT_LIVE: { from: ['APPROVED'], to: 'SUBMITTED' },
};

export function nextStatus(action: TransitionAction, from: PropertyStatus): PropertyStatus | null {
  const rule = TRANSITIONS[action];
  return rule.from.includes(from) ? rule.to : null;
}

/** Statuses from which the landlord may edit listing content directly. */
export function landlordCanEditDirectly(status: PropertyStatus): boolean {
  return status === 'DRAFT' || status === 'CHANGES_REQUESTED';
}

export function isPubliclyVisible(status: PropertyStatus): boolean {
  return status === 'APPROVED';
}

/** Every item must be true before a listing can be approved. */
export const VERIFICATION_CHECKLIST = [
  'ownershipDocumentsChecked',
  'siteVisitCompleted',
  'photosMatchProperty',
  'priceChecked',
  'utilitiesConfirmed',
] as const;

export type VerificationChecklist = Record<(typeof VERIFICATION_CHECKLIST)[number], boolean>;

export function missingChecklistItems(checklist: Partial<VerificationChecklist> | undefined): string[] {
  return VERIFICATION_CHECKLIST.filter((k) => checklist?.[k] !== true);
}

/** Minimum content required before a listing can be submitted for review. */
export interface SubmitCompleteness {
  hasTitle: boolean;
  hasDescription: boolean;
  hasRent: boolean;
  hasLocation: boolean;
  hasCoordinates: boolean;
  imageCount: number;
}

export const MIN_IMAGES_TO_SUBMIT = 1;

export function missingForSubmit(c: SubmitCompleteness): string[] {
  const missing: string[] = [];
  if (!c.hasTitle) missing.push('title');
  if (!c.hasDescription) missing.push('description');
  if (!c.hasRent) missing.push('monthlyRent');
  if (!c.hasLocation) missing.push('location');
  if (!c.hasCoordinates) missing.push('location.latitude and location.longitude');
  if (c.imageCount < MIN_IMAGES_TO_SUBMIT) missing.push(`at least ${MIN_IMAGES_TO_SUBMIT} photo`);
  return missing;
}

/** Fields whose change is recorded in price history. */
export function priceChanged(
  before: { monthlyRentMinor: number; advanceMinor: number },
  after: { monthlyRentMinor: number; advanceMinor: number },
): boolean {
  return before.monthlyRentMinor !== after.monthlyRentMinor || before.advanceMinor !== after.advanceMinor;
}
