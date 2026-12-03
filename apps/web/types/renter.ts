import type { PropertyApi } from '~/types/property';

/** Passport summary as returned by GET /renters/me/passport. */
export interface PassportSummary {
  profile: { householdSize: number | null };
  preferences: PreferencesView;
  documents: DocumentRow[];
  completeness: { percent: number; complete: boolean; missing: string[] };
}

export interface PreferencesView {
  preferredCities: string[];
  preferredNeighborhoods: string[];
  budgetMin: string | null;
  budgetMax: string | null;
  propertyTypes: string[];
  minBedrooms: number | null;
  minBathrooms: number | null;
  furnishingPreference: string | null;
  requiredAmenityKeys: string[];
  needsWater: boolean;
  needsElectricity: boolean;
  needsInternet: boolean;
  needsParking: boolean;
  expectedMoveInDate: string | null;
}

export interface DocumentRow {
  id: string;
  kind: string;
  status: 'UPLOADED' | 'VERIFIED' | 'REJECTED';
  mimeType: string;
  sizeBytes: number;
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface ApplicationRow {
  id: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  decidedAt: string | null;
  property: { reference: string; title: string; monthlyRentMinor?: number };
}

export interface ApplicationDetail {
  id: string;
  status: string;
  isOpen: boolean;
  createdAt: string;
  decidedAt: string | null;
  property: { reference: string; title: string };
  timeline: { fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }[];
}

export interface InquiryRow {
  id: string;
  message: string;
  status: 'NEW' | 'CONTACTED' | 'CLOSED';
  createdAt: string;
  property: { reference: string; title: string; status: string };
}

export interface SavedRow {
  savedAt: string;
  property: PropertyApi;
}

export interface MatchItem {
  property: PropertyApi;
  match: { percent: number; reasons: string[] };
}

export interface MatchResponse {
  hasPreferences: boolean;
  items: MatchItem[];
}
