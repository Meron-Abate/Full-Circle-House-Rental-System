/** "15000.00" → "ETB 15,000". Amounts from the API are decimal strings, so no float rounding touches them. */
export function formatEtb(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  const n = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(n)) return '—';
  return `ETB ${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export const PROPERTY_TYPE_LABEL: Record<string, string> = {
  APARTMENT: 'Apartment',
  HOUSE: 'House',
  VILLA: 'Villa',
  COMPOUND: 'Compound',
  ROOM: 'Room',
  STUDIO: 'Studio',
};

export const FURNISHING_LABEL: Record<string, string> = {
  UNFURNISHED: 'Unfurnished',
  PARTLY_FURNISHED: 'Partly furnished',
  FULLY_FURNISHED: 'Fully furnished',
};

/** Plain-language labels for application statuses, as a renter sees them. */
export const APPLICATION_STATUS_LABEL: Record<
  string,
  { label: string; tone: 'open' | 'action' | 'good' | 'closed' }
> = {
  SUBMITTED: { label: 'Submitted', tone: 'open' },
  UNDER_REVIEW: { label: 'Under review', tone: 'open' },
  INFO_REQUESTED: { label: 'We need more information', tone: 'action' },
  ACCEPTED: { label: 'Accepted', tone: 'good' },
  REJECTED: { label: 'Not successful', tone: 'closed' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'closed' },
};

export const DOCUMENT_STATUS_LABEL: Record<string, { label: string; tone: 'open' | 'good' | 'closed' }> = {
  UPLOADED: { label: 'Waiting for review', tone: 'open' },
  VERIFIED: { label: 'Verified', tone: 'good' },
  REJECTED: { label: 'Needs replacing', tone: 'closed' },
};

export const DOCUMENT_KIND_LABEL: Record<string, string> = {
  IDENTITY_CARD: 'Identity card',
  PASSPORT: 'Passport',
  EMPLOYMENT_LETTER: 'Employment letter',
  BANK_STATEMENT: 'Bank statement',
  OTHER: 'Other document',
};

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
