/**
 * Rental application lifecycle (Stage 5). Pure rules, no framework code.
 *
 *   SUBMITTED --start review--> UNDER_REVIEW --request info--> INFO_REQUESTED
 *       |                          |  ^                            |
 *       |                          |  +------- renter responds ----+
 *       |                          +--accept--> ACCEPTED
 *       |                          +--reject--> REJECTED
 *       +--renter withdraws--> WITHDRAWN   (also from UNDER_REVIEW and INFO_REQUESTED)
 *
 * Terminal: ACCEPTED, REJECTED, WITHDRAWN. Acceptance here is a staff decision on the
 * application only; the agreement itself is Stage 7.
 */

export type ApplicationStatus =
  'SUBMITTED' | 'UNDER_REVIEW' | 'INFO_REQUESTED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';

export type ApplicationAction =
  'START_REVIEW' | 'REQUEST_INFO' | 'RESPOND' | 'ACCEPT' | 'REJECT' | 'WITHDRAW';

const RULES: Record<ApplicationAction, { from: ApplicationStatus[]; to: ApplicationStatus }> = {
  START_REVIEW: { from: ['SUBMITTED'], to: 'UNDER_REVIEW' },
  REQUEST_INFO: { from: ['UNDER_REVIEW'], to: 'INFO_REQUESTED' },
  RESPOND: { from: ['INFO_REQUESTED'], to: 'UNDER_REVIEW' },
  ACCEPT: { from: ['UNDER_REVIEW'], to: 'ACCEPTED' },
  REJECT: { from: ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'], to: 'REJECTED' },
  WITHDRAW: { from: ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'], to: 'WITHDRAWN' },
};

export function nextApplicationStatus(
  action: ApplicationAction,
  from: ApplicationStatus,
): ApplicationStatus | null {
  const rule = RULES[action];
  return rule.from.includes(from) ? rule.to : null;
}

/** An application still needs attention from the renter or the team. */
export function isOpen(status: ApplicationStatus): boolean {
  return status === 'SUBMITTED' || status === 'UNDER_REVIEW' || status === 'INFO_REQUESTED';
}
