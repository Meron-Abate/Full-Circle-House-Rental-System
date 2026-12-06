import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextApplicationStatus, isOpen } from './application.rules.js';
import { matchProperty, RenterPrefs, CandidateProperty } from './matching.rules.js';
import { passportCompleteness } from './passport.rules.js';

const emptyPrefs: RenterPrefs = {
  preferredCities: [],
  preferredNeighborhoods: [],
  budgetMinMinor: null,
  budgetMaxMinor: null,
  propertyTypes: [],
  minBedrooms: null,
  minBathrooms: null,
  furnishingPreference: null,
  requiredAmenityKeys: [],
  needsWater: false,
  needsElectricity: false,
  needsInternet: false,
  needsParking: false,
};

const home: CandidateProperty = {
  city: 'Addis Ababa',
  neighborhood: 'Bole',
  type: 'APARTMENT',
  bedrooms: 2,
  bathrooms: 1,
  furnishing: 'PARTLY_FURNISHED',
  monthlyRentMinor: 1500000,
  amenityKeys: ['parking', 'generator'],
  utilities: { water: true, electricity: true, internet: false, parking: true },
  isAvailable: true,
};

test('applications move forward along the allowed path only', () => {
  assert.equal(nextApplicationStatus('START_REVIEW', 'SUBMITTED'), 'UNDER_REVIEW');
  assert.equal(nextApplicationStatus('REQUEST_INFO', 'UNDER_REVIEW'), 'INFO_REQUESTED');
  assert.equal(nextApplicationStatus('RESPOND', 'INFO_REQUESTED'), 'UNDER_REVIEW');
  assert.equal(nextApplicationStatus('ACCEPT', 'UNDER_REVIEW'), 'ACCEPTED');
  assert.equal(nextApplicationStatus('ACCEPT', 'SUBMITTED'), null, 'must be reviewed before acceptance');
});

test('terminal applications cannot change', () => {
  for (const a of ['START_REVIEW', 'ACCEPT', 'REJECT', 'WITHDRAW', 'RESPOND'] as const) {
    assert.equal(nextApplicationStatus(a, 'WITHDRAWN'), null, a);
  }
  assert.equal(isOpen('ACCEPTED'), false);
  assert.equal(isOpen('UNDER_REVIEW'), true);
});

test('a renter can withdraw while the application is open', () => {
  assert.equal(nextApplicationStatus('WITHDRAW', 'SUBMITTED'), 'WITHDRAWN');
  assert.equal(nextApplicationStatus('WITHDRAW', 'INFO_REQUESTED'), 'WITHDRAWN');
  assert.equal(nextApplicationStatus('WITHDRAW', 'ACCEPTED'), null);
});

test('no preferences means eligible with a full score', () => {
  const r = matchProperty(emptyPrefs, home);
  assert.equal(r.eligible, true);
  assert.equal(r.percent, 100);
});

test('budget is a hard limit in both directions', () => {
  const tooHigh = matchProperty({ ...emptyPrefs, budgetMaxMinor: 1000000 }, home);
  assert.equal(tooHigh.eligible, false);
  assert.match(tooHigh.unmet[0], /above your maximum/);

  const inside = matchProperty({ ...emptyPrefs, budgetMinMinor: 1000000, budgetMaxMinor: 2000000 }, home);
  assert.equal(inside.eligible, true);
  assert.ok(inside.reasons.some((r) => /Within your budget/.test(r)));
});

test('a city outside the preferred list is excluded; the match ignores case', () => {
  assert.equal(matchProperty({ ...emptyPrefs, preferredCities: ['Hawassa'] }, home).eligible, false);
  assert.equal(matchProperty({ ...emptyPrefs, preferredCities: ['addis ababa'] }, home).eligible, true);
});

test('required amenities and utilities are hard requirements', () => {
  assert.equal(matchProperty({ ...emptyPrefs, requiredAmenityKeys: ['balcony'] }, home).eligible, false);
  assert.equal(matchProperty({ ...emptyPrefs, needsInternet: true }, home).eligible, false);
  assert.equal(matchProperty({ ...emptyPrefs, needsWater: true }, home).eligible, true);
});

test('the brief example: budget, neighbourhood and two bedrooms are explained', () => {
  const r = matchProperty(
    { ...emptyPrefs, budgetMaxMinor: 2000000, preferredNeighborhoods: ['Bole'], minBedrooms: 2 },
    home,
  );
  assert.equal(r.eligible, true);
  assert.equal(r.percent, 100);
  assert.ok(r.reasons.some((x) => x.includes('preferred neighbourhood')));
  assert.ok(r.reasons.some((x) => x.includes('2-bedroom')));
});

test('soft criteria lower the percentage without excluding the home', () => {
  const r = matchProperty({ ...emptyPrefs, preferredNeighborhoods: ['Kazanchis'], minBedrooms: 2 }, home);
  assert.equal(r.eligible, true);
  assert.equal(r.score, 20);
  assert.equal(r.maxScore, 45);
  assert.equal(r.percent, 44);
});

test('an unavailable home is never eligible', () => {
  assert.equal(matchProperty(emptyPrefs, { ...home, isAvailable: false }).eligible, false);
});

test('passport completeness lists what is missing', () => {
  const none = passportCompleteness({
    householdSize: null,
    hasPreferences: false,
    expectedMoveInDate: null,
    identityUploaded: false,
  });
  assert.equal(none.percent, 0);
  assert.equal(none.missing.length, 4);
  assert.equal(none.complete, false);

  const full = passportCompleteness({
    householdSize: 3,
    hasPreferences: true,
    expectedMoveInDate: new Date(),
    identityUploaded: true,
  });
  assert.equal(full.percent, 100);
  assert.equal(full.complete, true);
});
