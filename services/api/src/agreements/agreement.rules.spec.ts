import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceOutstanding,
  canRespondToOffer,
  escapeHtml,
  fullyApproved,
  fullySigned,
  missingTerms,
  nextAgreementStatus,
  renderAgreementHtml,
  termsEditable,
  TermsInput,
} from './agreement.rules.js';

const complete: TermsInput = {
  monthlyRentMinor: 1500000,
  advanceMinor: 1500000,
  leaseMonths: 12,
  startDate: new Date('2027-02-01'),
  paymentTerms: 'Monthly, in advance, by the 5th.',
  responsibilities: 'Landlord repairs structure; renter keeps the home clean.',
  terminationTerms: 'Two months written notice.',
};

test('the agreement moves forward only along its path', () => {
  assert.equal(nextAgreementStatus('SUBMIT', 'DRAFTING'), 'UNDER_REVIEW');
  assert.equal(nextAgreementStatus('FULLY_APPROVED', 'UNDER_REVIEW'), 'SIGNING');
  assert.equal(nextAgreementStatus('FULLY_SIGNED', 'SIGNING'), 'SIGNED');
  assert.equal(nextAgreementStatus('ACTIVATE', 'SIGNED'), 'ACTIVE');
  assert.equal(nextAgreementStatus('SUBMIT', 'SIGNING'), null, 'cannot skip review');
  assert.equal(nextAgreementStatus('FULLY_SIGNED', 'UNDER_REVIEW'), null, 'cannot sign before approval');
});

test('changing terms sends an agreement back to drafting; signed agreements are fixed', () => {
  assert.equal(nextAgreementStatus('REOPEN', 'UNDER_REVIEW'), 'DRAFTING');
  assert.equal(nextAgreementStatus('REOPEN', 'SIGNING'), 'DRAFTING');
  assert.equal(nextAgreementStatus('REOPEN', 'SIGNED'), null);
  assert.equal(termsEditable('SIGNING'), true);
  assert.equal(termsEditable('SIGNED'), false);
  assert.equal(termsEditable('ACTIVE'), false);
});

test('cancellation is possible until signed, and nothing leaves a cancelled agreement', () => {
  assert.equal(nextAgreementStatus('CANCEL', 'SIGNING'), 'CANCELLED');
  assert.equal(nextAgreementStatus('CANCEL', 'SIGNED'), null);
  assert.equal(nextAgreementStatus('SUBMIT', 'CANCELLED'), null);
});

test('a complete set of terms has nothing missing', () => {
  assert.deepEqual(missingTerms(complete), []);
});

test('missing or invalid terms are listed by name', () => {
  const missing = missingTerms({
    ...complete,
    leaseMonths: null,
    startDate: null,
    paymentTerms: ' ',
    monthlyRentMinor: 0,
  });
  assert.ok(missing.includes('lease length (1–60 months)'));
  assert.ok(missing.includes('start date'));
  assert.ok(missing.includes('payment terms'));
  assert.ok(missing.includes('monthly rent'));
  assert.equal(missingTerms({ ...complete, leaseMonths: 61 }).length, 1);
});

test('the other party accepts an offer; the author cannot accept their own', () => {
  assert.equal(canRespondToOffer('RENTER', 'LANDLORD'), true);
  assert.equal(canRespondToOffer('LANDLORD', 'RENTER'), true);
  assert.equal(canRespondToOffer('RENTER', 'RENTER'), false);
  assert.equal(canRespondToOffer('TEAM', 'LANDLORD'), true, 'either party can answer a team offer');
  assert.equal(canRespondToOffer('RENTER', 'TEAM'), false, 'the team does not accept offers');
});

test('approval needs both landlord and renter', () => {
  assert.equal(fullyApproved(['LANDLORD']), false);
  assert.equal(fullyApproved(['RENTER']), false);
  assert.equal(fullyApproved(['LANDLORD', 'RENTER']), true);
});

test('signing needs landlord, renter and the company', () => {
  assert.equal(fullySigned(['LANDLORD', 'RENTER']), false);
  assert.equal(fullySigned(['LANDLORD', 'RENTER', 'COMPANY']), true);
});

test('the advance outstanding is what is left after payments, never negative', () => {
  assert.equal(advanceOutstanding(3000000, [1000000, 500000]), 1500000);
  assert.equal(advanceOutstanding(3000000, [3500000]), 0);
  assert.equal(advanceOutstanding(0, []), 0);
});

test('user text is escaped in the agreement document, so it cannot inject markup', () => {
  assert.equal(
    escapeHtml('<script>"x" & \'y\'</script>'),
    '&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;',
  );
  const html = renderAgreementHtml({
    reference: 'AG-000001',
    version: 2,
    generatedOn: '2027-01-10',
    propertyReference: 'PR-000001',
    propertyTitle: '<img src=x onerror=alert(1)>',
    propertyAddress: 'Bole',
    landlordName: 'Owner',
    renterName: 'Renter',
    terms: complete,
  });
  assert.equal(html.includes('<img src=x'), false);
  assert.ok(html.includes('&lt;img src=x'));
  assert.ok(html.includes('Draft for review'), 'the document states it is pending legal review');
  assert.ok(html.includes('ETB 15,000.00') || html.includes('ETB 15,000'));
});
