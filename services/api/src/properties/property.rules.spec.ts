import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPubliclyVisible,
  landlordCanEditDirectly,
  missingChecklistItems,
  missingForSubmit,
  nextStatus,
  priceChanged,
  VERIFICATION_CHECKLIST,
} from './property.rules.js';
import { formatMinorAsEtb, parseEtbToMinor } from './money.js';

test('a draft can be submitted; a submitted listing cannot be submitted again', () => {
  assert.equal(nextStatus('SUBMIT', 'DRAFT'), 'SUBMITTED');
  assert.equal(nextStatus('SUBMIT', 'CHANGES_REQUESTED'), 'SUBMITTED');
  assert.equal(nextStatus('SUBMIT', 'SUBMITTED'), null);
  assert.equal(nextStatus('SUBMIT', 'APPROVED'), null);
});

test('review path: submitted → in verification → approved', () => {
  assert.equal(nextStatus('START_REVIEW', 'SUBMITTED'), 'IN_VERIFICATION');
  assert.equal(nextStatus('APPROVE', 'IN_VERIFICATION'), 'APPROVED');
  assert.equal(nextStatus('APPROVE', 'SUBMITTED'), null, 'cannot approve without starting review');
});

test('a draft cannot be approved or rejected directly', () => {
  assert.equal(nextStatus('APPROVE', 'DRAFT'), null);
  assert.equal(nextStatus('REJECT', 'DRAFT'), null);
  assert.equal(nextStatus('REQUEST_CHANGES', 'DRAFT'), null);
});

test('suspension only applies to approved listings and is reversed by restore', () => {
  assert.equal(nextStatus('SUSPEND', 'APPROVED'), 'SUSPENDED');
  assert.equal(nextStatus('SUSPEND', 'DRAFT'), null);
  assert.equal(nextStatus('RESTORE', 'SUSPENDED'), 'APPROVED');
  assert.equal(nextStatus('RESTORE', 'APPROVED'), null);
});

test('a live listing edited by its owner goes back to submitted', () => {
  assert.equal(nextStatus('LANDLORD_EDIT_LIVE', 'APPROVED'), 'SUBMITTED');
  assert.equal(nextStatus('LANDLORD_EDIT_LIVE', 'DRAFT'), null);
});

test('landlords edit directly only in draft or after requested changes', () => {
  assert.equal(landlordCanEditDirectly('DRAFT'), true);
  assert.equal(landlordCanEditDirectly('CHANGES_REQUESTED'), true);
  assert.equal(landlordCanEditDirectly('SUBMITTED'), false);
  assert.equal(landlordCanEditDirectly('IN_VERIFICATION'), false);
  assert.equal(landlordCanEditDirectly('REJECTED'), false);
});

test('only approved listings are public', () => {
  const statuses = [
    'DRAFT',
    'SUBMITTED',
    'IN_VERIFICATION',
    'CHANGES_REQUESTED',
    'REJECTED',
    'SUSPENDED',
  ] as const;
  for (const s of statuses) assert.equal(isPubliclyVisible(s), false, s);
  assert.equal(isPubliclyVisible('APPROVED'), true);
});

test('approval needs every checklist item ticked', () => {
  const all = Object.fromEntries(VERIFICATION_CHECKLIST.map((k) => [k, true]));
  assert.deepEqual(missingChecklistItems(all), []);

  const partial = { ...all, priceChecked: false };
  assert.deepEqual(missingChecklistItems(partial), ['priceChecked']);
  assert.equal(missingChecklistItems(undefined).length, VERIFICATION_CHECKLIST.length);
});

test('submission reports exactly what is missing', () => {
  const complete = {
    hasTitle: true,
    hasDescription: true,
    hasRent: true,
    hasLocation: true,
    hasCoordinates: true,
    imageCount: 1,
  };
  assert.deepEqual(missingForSubmit(complete), []);
  assert.deepEqual(missingForSubmit({ ...complete, imageCount: 0, hasCoordinates: false }), [
    'location.latitude and location.longitude',
    'at least 1 photo',
  ]);
});

test('price history is written only when rent or advance actually changes', () => {
  const base = { monthlyRentMinor: 1500000, advanceMinor: 3000000 };
  assert.equal(priceChanged(base, { ...base }), false);
  assert.equal(priceChanged(base, { ...base, monthlyRentMinor: 1600000 }), true);
  assert.equal(priceChanged(base, { ...base, advanceMinor: 0 }), true);
});

test('ETB amounts parse into santim without floating-point error', () => {
  assert.equal(parseEtbToMinor('15000'), 1500000);
  assert.equal(parseEtbToMinor('15000.5'), 1500050);
  assert.equal(parseEtbToMinor('12.34'), 1234);
  assert.equal(parseEtbToMinor('0.1'), 10);
  assert.equal(parseEtbToMinor('0'), 0);
});

test('invalid ETB amounts are rejected', () => {
  for (const bad of ['-5', '1.234', 'abc', '', '1,000', '1e3', ' 5']) {
    assert.throws(() => parseEtbToMinor(bad), /Invalid ETB amount/, bad);
  }
});

test('santim format back to ETB text', () => {
  assert.equal(formatMinorAsEtb(1500050), '15000.50');
  assert.equal(formatMinorAsEtb(5), '0.05');
  assert.equal(formatMinorAsEtb(0), '0.00');
});
