/**
 * Renter passport completeness (brief section 5.3). Which items count as "complete enough to apply"
 * is a proposal; see docs/stage-5-renters.md.
 */

export interface PassportFacts {
  householdSize: number | null;
  hasPreferences: boolean;
  expectedMoveInDate: Date | null;
  identityUploaded: boolean;
}

export interface PassportCompleteness {
  percent: number;
  complete: boolean;
  missing: string[];
}

export const PASSPORT_ITEMS = {
  householdSize: 'household size',
  preferences: 'what you are looking for (area, budget or preferences)',
  moveInDate: 'expected move-in date',
  identity: 'identity document',
} as const;

export function passportCompleteness(f: PassportFacts): PassportCompleteness {
  const checks: [boolean, string][] = [
    [f.householdSize !== null, PASSPORT_ITEMS.householdSize],
    [f.hasPreferences, PASSPORT_ITEMS.preferences],
    [f.expectedMoveInDate !== null, PASSPORT_ITEMS.moveInDate],
    [f.identityUploaded, PASSPORT_ITEMS.identity],
  ];
  const missing = checks.filter(([ok]) => !ok).map(([, label]) => label);
  const done = checks.length - missing.length;
  return {
    percent: Math.round((done / checks.length) * 100),
    complete: missing.length === 0,
    missing,
  };
}
