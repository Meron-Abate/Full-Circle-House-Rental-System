import type { AmenityOption, PropertyApi, PropertyListing } from '~/types/property';
import { FURNISHING_LABEL, PROPERTY_TYPE_LABEL, formatEtb } from './useFormat';

/** Adds display labels and formatted money to a raw API listing. */
export function decorateProperty(p: PropertyApi): PropertyListing {
  return {
    ...p,
    typeLabel: PROPERTY_TYPE_LABEL[p.type] ?? p.type,
    furnishingLabel: FURNISHING_LABEL[p.furnishing] ?? p.furnishing,
    rentFormatted: formatEtb(p.monthlyRent),
    advanceFormatted: formatEtb(p.advance),
  };
}

export function useAmenities() {
  const { apiBase } = useApi();
  return useAsyncData<AmenityOption[]>('amenities', () => $fetch<AmenityOption[]>(`${apiBase}/amenities`), {
    default: () => [],
  });
}
