/**
 * Viewing appointment lifecycle and validation (Stage 6). Pure rules, no framework code.
 *
 *   REQUESTED ──coordinator proposes a time──▶ PROPOSED ──landlord accepts──▶ CONFIRMED
 *       ▲                                         │                              │
 *       └────────── landlord declines ────────────┘                              ├─ completed ──▶ COMPLETED
 *                                                                               ├─ renter did not come ──▶ NO_SHOW
 *   CONFIRMED ──coordinator proposes another time──▶ PROPOSED                    │
 *   REQUESTED / PROPOSED / CONFIRMED ──cancel (renter or team)──▶ CANCELLED
 *
 * A renter can give feedback once the viewing is COMPLETED.
 */

export type ViewingStatus = 'REQUESTED' | 'PROPOSED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export type ViewingAction = 'PROPOSE' | 'ACCEPT' | 'DECLINE' | 'COMPLETE' | 'NO_SHOW' | 'CANCEL';

const RULES: Record<ViewingAction, { from: ViewingStatus[]; to: ViewingStatus }> = {
  PROPOSE: { from: ['REQUESTED', 'PROPOSED', 'CONFIRMED'], to: 'PROPOSED' },
  ACCEPT: { from: ['PROPOSED'], to: 'CONFIRMED' },
  DECLINE: { from: ['PROPOSED'], to: 'REQUESTED' },
  COMPLETE: { from: ['CONFIRMED'], to: 'COMPLETED' },
  NO_SHOW: { from: ['CONFIRMED'], to: 'NO_SHOW' },
  CANCEL: { from: ['REQUESTED', 'PROPOSED', 'CONFIRMED'], to: 'CANCELLED' },
};

export function nextViewingStatus(action: ViewingAction, from: ViewingStatus): ViewingStatus | null {
  const rule = RULES[action];
  return rule.from.includes(from) ? rule.to : null;
}

export function isOpenViewing(status: ViewingStatus): boolean {
  return status === 'REQUESTED' || status === 'PROPOSED' || status === 'CONFIRMED';
}

export const VIEWING_LIMITS = {
  /** A renter's window may not be wider than this. */
  maxWindowDays: 14,
  /** Nobody can be asked to view a home in the next hour. */
  minLeadMinutes: 60,
} as const;

export function validateRequestedWindow(from: Date, to: Date, now: Date): string | null {
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 'Choose a valid start and end time';
  if (from >= to) return 'The end time must be after the start time';
  const days = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
  if (days > VIEWING_LIMITS.maxWindowDays)
    return `Choose a window of ${VIEWING_LIMITS.maxWindowDays} days or less`;
  if (from.getTime() < now.getTime() + VIEWING_LIMITS.minLeadMinutes * 60 * 1000) {
    return `Choose a time at least ${VIEWING_LIMITS.minLeadMinutes} minutes from now`;
  }
  return null;
}

export function validateProposedTime(at: Date, now: Date): string | null {
  if (Number.isNaN(at.getTime())) return 'Choose a valid date and time';
  if (at.getTime() < now.getTime() + VIEWING_LIMITS.minLeadMinutes * 60 * 1000) {
    return `Propose a time at least ${VIEWING_LIMITS.minLeadMinutes} minutes from now`;
  }
  return null;
}

/** Feedback is allowed once, after the viewing has taken place. */
export function canGiveFeedback(status: ViewingStatus, existingRating: number | null): boolean {
  return status === 'COMPLETED' && existingRating === null;
}

/** The first name only, for landlords. Full details are shared by the team when a viewing is confirmed. */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? '';
}
