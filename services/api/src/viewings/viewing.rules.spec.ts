import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canGiveFeedback,
  firstName,
  isOpenViewing,
  nextViewingStatus,
  validateProposedTime,
  validateRequestedWindow,
} from './viewing.rules.js';

const now = new Date('2027-01-10T08:00:00Z');
const hours = (h: number) => new Date(now.getTime() + h * 60 * 60 * 1000);

test('the viewing path: request, propose, accept, complete', () => {
  assert.equal(nextViewingStatus('PROPOSE', 'REQUESTED'), 'PROPOSED');
  assert.equal(nextViewingStatus('ACCEPT', 'PROPOSED'), 'CONFIRMED');
  assert.equal(nextViewingStatus('COMPLETE', 'CONFIRMED'), 'COMPLETED');
});

test('a landlord can decline a proposed time, which returns the request to the team', () => {
  assert.equal(nextViewingStatus('DECLINE', 'PROPOSED'), 'REQUESTED');
  assert.equal(nextViewingStatus('DECLINE', 'CONFIRMED'), null);
});

test('a confirmed viewing can be rescheduled by proposing another time', () => {
  assert.equal(nextViewingStatus('PROPOSE', 'CONFIRMED'), 'PROPOSED');
});

test('a time cannot be accepted before it is proposed, or completed before it is confirmed', () => {
  assert.equal(nextViewingStatus('ACCEPT', 'REQUESTED'), null);
  assert.equal(nextViewingStatus('COMPLETE', 'PROPOSED'), null);
  assert.equal(nextViewingStatus('NO_SHOW', 'REQUESTED'), null);
});

test('finished viewings cannot be cancelled or changed', () => {
  for (const a of ['PROPOSE', 'ACCEPT', 'CANCEL', 'COMPLETE'] as const) {
    assert.equal(nextViewingStatus(a, 'COMPLETED'), null, a);
    assert.equal(nextViewingStatus(a, 'CANCELLED'), null, a);
  }
  assert.equal(isOpenViewing('COMPLETED'), false);
  assert.equal(isOpenViewing('CONFIRMED'), true);
});

test('any open viewing can be cancelled', () => {
  assert.equal(nextViewingStatus('CANCEL', 'REQUESTED'), 'CANCELLED');
  assert.equal(nextViewingStatus('CANCEL', 'PROPOSED'), 'CANCELLED');
  assert.equal(nextViewingStatus('CANCEL', 'CONFIRMED'), 'CANCELLED');
});

test('a requested window must be ordered, bounded and in the future', () => {
  assert.equal(validateRequestedWindow(hours(5), hours(4), now), 'The end time must be after the start time');
  assert.match(validateRequestedWindow(hours(0.5), hours(3), now) ?? '', /at least 60 minutes/);
  assert.match(validateRequestedWindow(hours(5), hours(5 + 24 * 20), now) ?? '', /14 days or less/);
  assert.equal(validateRequestedWindow(hours(5), hours(8), now), null);
  assert.match(validateRequestedWindow(new Date('x'), hours(8), now) ?? '', /valid/);
});

test('a proposed time must be at least an hour away', () => {
  assert.equal(validateProposedTime(hours(0.5), now) === null, false);
  assert.equal(validateProposedTime(hours(3), now), null);
});

test('feedback is given once, after completion', () => {
  assert.equal(canGiveFeedback('COMPLETED', null), true);
  assert.equal(canGiveFeedback('COMPLETED', 4), false);
  assert.equal(canGiveFeedback('CONFIRMED', null), false);
});

test('landlords see only a first name', () => {
  assert.equal(firstName('  Hiwot   Alemu '), 'Hiwot');
  assert.equal(firstName('Solo'), 'Solo');
});
