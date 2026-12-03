/** Shape returned by the API for a property (see services/api/src/properties/properties.service.ts). */
export interface PropertyApi {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  bedrooms: number;
  bathrooms: number;
  sizeSqm: number | null;
  furnishing: string;
  monthlyRent: string;
  advance: string;
  additionalChargesNote: string | null;
  rentalRequirements: string | null;
  neighbourhoodNotes: string | null;
  nearbyPlaces: NearbyPlace[];
  utilities: { water: boolean; electricity: boolean; internet: boolean; parking: boolean };
  isAvailable: boolean;
  availableFrom: string | null;
  lastVerifiedAt: string | null;
  publishedAt: string | null;
  version: number;
  location: {
    city: string;
    neighborhood: string;
    streetAddress: string | null;
    landmark: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  amenities: { key: string; name: string; category: string }[];
  media: {
    id: string;
    kind: 'IMAGE' | 'VIDEO';
    mimeType: string;
    sizeBytes: number;
    isCover: boolean;
    url: string;
  }[];
}

export type NearbyKind = 'SCHOOL' | 'HEALTH' | 'MARKET' | 'TRANSPORT' | 'FACILITY';

export interface NearbyPlace {
  kind: NearbyKind;
  name: string;
  distanceM: number | null;
}

export const NEARBY_KIND_LABEL: Record<NearbyKind, string> = {
  SCHOOL: 'School',
  HEALTH: 'Health',
  MARKET: 'Market',
  TRANSPORT: 'Transport',
  FACILITY: 'Facility',
};

export interface PropertyListing extends PropertyApi {
  typeLabel: string;
  furnishingLabel: string;
  rentFormatted: string;
  advanceFormatted: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AmenityOption {
  key: string;
  name: string;
  category: string;
}
