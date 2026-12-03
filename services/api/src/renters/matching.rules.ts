/**
 * Rule-based property matching (brief section 4.3). Deterministic and explainable:
 * every result says why a listing fits, and which requirement it misses.
 *
 * Hard requirements exclude a listing. Soft criteria add to a score. The score is shown
 * as a percentage of the criteria the renter actually set, so it is comparable across searches.
 */

export interface RenterPrefs {
  preferredCities: string[];
  preferredNeighborhoods: string[];
  budgetMinMinor: number | null;
  budgetMaxMinor: number | null;
  propertyTypes: string[];
  minBedrooms: number | null;
  minBathrooms: number | null;
  furnishingPreference: string | null;
  requiredAmenityKeys: string[];
  needsWater: boolean;
  needsElectricity: boolean;
  needsInternet: boolean;
  needsParking: boolean;
}

export interface CandidateProperty {
  city: string;
  neighborhood: string;
  type: string;
  bedrooms: number;
  bathrooms: number;
  furnishing: string;
  monthlyRentMinor: number;
  amenityKeys: string[];
  utilities: { water: boolean; electricity: boolean; internet: boolean; parking: boolean };
  isAvailable: boolean;
}

export interface MatchResult {
  eligible: boolean;
  score: number;
  maxScore: number;
  percent: number;
  reasons: string[];
  unmet: string[];
}

/** Default weights. Proposals from the brief's example; to be confirmed. */
export const WEIGHTS = {
  neighborhood: 25,
  bedroomsExact: 20,
  bedroomsAbove: 10,
  bathrooms: 10,
  propertyType: 10,
  furnishing: 10,
  amenityEach: 5,
  amenityCap: 20,
  utilityEach: 5,
} as const;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const etb = (minor: number) => `ETB ${(minor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

type UtilityKey = 'water' | 'electricity' | 'internet' | 'parking';

function utilityNeeds(prefs: RenterPrefs): { needed: boolean; label: string }[] {
  return [
    { needed: prefs.needsWater, label: 'water' },
    { needed: prefs.needsElectricity, label: 'electricity' },
    { needed: prefs.needsInternet, label: 'internet' },
    { needed: prefs.needsParking, label: 'parking' },
  ];
}

export function matchProperty(prefs: RenterPrefs, p: CandidateProperty): MatchResult {
  const reasons: string[] = [];
  const unmet: string[] = [];
  let score = 0;
  let maxScore = 0;

  // ---- hard requirements -------------------------------------------------
  if (!p.isAvailable) unmet.push('The home is not available right now');
  if (prefs.budgetMaxMinor !== null && p.monthlyRentMinor > prefs.budgetMaxMinor) {
    unmet.push(`Rent is above your maximum of ${etb(prefs.budgetMaxMinor)}`);
  }
  if (prefs.budgetMinMinor !== null && p.monthlyRentMinor < prefs.budgetMinMinor) {
    unmet.push(`Rent is below your minimum of ${etb(prefs.budgetMinMinor)}`);
  }
  if (prefs.preferredCities.length > 0 && !prefs.preferredCities.some((c) => same(c, p.city))) {
    unmet.push(`Not in your preferred cities (${prefs.preferredCities.join(', ')})`);
  }
  for (const key of prefs.requiredAmenityKeys) {
    if (!p.amenityKeys.includes(key)) unmet.push(`Missing required amenity: ${key}`);
  }
  for (const u of utilityNeeds(prefs)) {
    if (u.needed && !p.utilities[u.label as UtilityKey]) unmet.push(`No ${u.label} available`);
  }

  // ---- soft criteria -----------------------------------------------------
  if (prefs.preferredNeighborhoods.length > 0) {
    maxScore += WEIGHTS.neighborhood;
    if (prefs.preferredNeighborhoods.some((n) => same(n, p.neighborhood))) {
      score += WEIGHTS.neighborhood;
      reasons.push(`In your preferred neighbourhood (${p.neighborhood})`);
    }
  }

  if (prefs.minBedrooms !== null) {
    maxScore += WEIGHTS.bedroomsExact;
    if (p.bedrooms === prefs.minBedrooms) {
      score += WEIGHTS.bedroomsExact;
      reasons.push(`Matches your ${p.bedrooms}-bedroom requirement`);
    } else if (p.bedrooms > prefs.minBedrooms) {
      score += WEIGHTS.bedroomsAbove;
      reasons.push(`Has more bedrooms (${p.bedrooms}) than you asked for`);
    } else {
      unmet.push(`Has ${p.bedrooms} bedroom(s); you asked for ${prefs.minBedrooms}`);
    }
  }

  if (prefs.minBathrooms !== null) {
    maxScore += WEIGHTS.bathrooms;
    if (p.bathrooms >= prefs.minBathrooms) {
      score += WEIGHTS.bathrooms;
      reasons.push(`Meets your bathroom requirement (${prefs.minBathrooms}+)`);
    } else {
      unmet.push(`Has ${p.bathrooms} bathroom(s); you asked for ${prefs.minBathrooms}`);
    }
  }

  if (prefs.propertyTypes.length > 0) {
    maxScore += WEIGHTS.propertyType;
    if (prefs.propertyTypes.includes(p.type)) {
      score += WEIGHTS.propertyType;
      reasons.push('A property type you chose');
    } else {
      unmet.push('Not one of your chosen property types');
    }
  }

  if (prefs.furnishingPreference) {
    maxScore += WEIGHTS.furnishing;
    if (p.furnishing === prefs.furnishingPreference) {
      score += WEIGHTS.furnishing;
      reasons.push('Furnishing matches your preference');
    } else {
      unmet.push('Furnishing differs from your preference');
    }
  }

  if (prefs.requiredAmenityKeys.length > 0) {
    const have = prefs.requiredAmenityKeys.filter((k) => p.amenityKeys.includes(k)).length;
    maxScore += Math.min(WEIGHTS.amenityCap, prefs.requiredAmenityKeys.length * WEIGHTS.amenityEach);
    score += Math.min(WEIGHTS.amenityCap, have * WEIGHTS.amenityEach);
    if (have === prefs.requiredAmenityKeys.length) reasons.push('Has all the amenities you need');
  }

  for (const u of utilityNeeds(prefs)) {
    if (!u.needed) continue;
    maxScore += WEIGHTS.utilityEach;
    if (p.utilities[u.label as UtilityKey]) {
      score += WEIGHTS.utilityEach;
      reasons.push(`Has ${u.label}`);
    }
  }

  if (prefs.budgetMaxMinor !== null && p.monthlyRentMinor <= prefs.budgetMaxMinor) {
    reasons.push(`Within your budget (up to ${etb(prefs.budgetMaxMinor)})`);
  }

  const eligible = unmet.length === 0;
  const percent = maxScore === 0 ? 100 : Math.round((score / maxScore) * 100);
  return { eligible, score, maxScore, percent, reasons, unmet };
}
