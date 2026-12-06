/**
 * End-to-end tests for the renter experience: passport, preferences, matching, saved homes,
 * enquiries, applications, document review and staff workflows.
 * Run with: npm run test:e2e
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';

const API_ROOT = path.resolve(import.meta.dirname, '..');
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://hrp:hrp_dev_password@127.0.0.1:5434/hrp_test?schema=public';
const ADMIN_EMAIL = 'admin-e2e@example.com';
const ADMIN_PASSWORD = 'Admin-E2E-Password-1';
const PASSWORD = 'Correct-Horse-42';
const MEDIA_DIR = mkdtempSync(path.join(os.tmpdir(), 'hrp-e2e-renters-'));

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: TEST_DATABASE_URL,
  NOTIFICATION_TRANSPORT: 'memory',
  JWT_SECRET: 'e2e-test-secret-value-that-is-long-enough',
  AUTH_RATE_LIMIT_MAX: '50',
  REDIS_HOST: process.env.REDIS_HOST ?? '127.0.0.1',
  REDIS_PORT: process.env.REDIS_PORT ?? '16379',
  BOOTSTRAP_ADMIN_EMAIL: ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_PASSWORD: ADMIN_PASSWORD,
  MEDIA_STORAGE_DIR: MEDIA_DIR,
  CORS_ORIGINS: 'http://localhost:3001',
});

type Json = Record<string, any>;

let app: INestApplication;
let baseUrl: string;
let prisma: PrismaClient;
let outbox: typeof import('../src/shared/notifications/notification.service.js').memoryOutbox;

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(120, 7),
]);
const PDF = Buffer.from('%PDF-1.4\n% test document\n1 0 obj << >> endobj\n%%EOF\n');

const FULL_CHECKLIST = {
  ownershipDocumentsChecked: true,
  siteVisitCompleted: true,
  photosMatchProperty: true,
  priceChecked: true,
  utilitiesConfirmed: true,
};

async function call(
  method: string,
  route: string,
  opts: { body?: unknown; token?: string } = {},
): Promise<{ status: number; body: Json }> {
  const res = await fetch(`${baseUrl}/api/v1${route}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  return {
    status: res.status,
    body: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : {},
  };
}

async function upload(
  token: string,
  route: string,
  bytes: Buffer,
  filename: string,
  type: string,
  fields: Record<string, string> = {},
) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), filename);
  const res = await fetch(`${baseUrl}/api/v1${route}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`.toLowerCase();
}

function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

function uniquePhone(): string {
  return '+2517' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
}

function listing(city: string, overrides: Json = {}): Json {
  return {
    title: 'Two-bedroom flat with parking',
    description: 'Quiet street, near shops and the main road.',
    type: 'APARTMENT',
    bedrooms: 2,
    bathrooms: 1,
    sizeSqm: 80,
    furnishing: 'PARTLY_FURNISHED',
    monthlyRent: '15000',
    advance: '15000',
    waterAvailable: true,
    electricityAvailable: true,
    internetAvailable: false,
    parkingAvailable: true,
    location: { city, neighborhood: 'Bole', latitude: 8.9995, longitude: 38.7896 },
    amenityKeys: ['parking'],
    ...overrides,
  };
}

/** Creates, photographs, submits and approves a listing. Returns its id and reference. */
async function approvedListing(
  landlordToken: string,
  reviewerToken: string,
  city: string,
  overrides: Json = {},
) {
  const created = await call('POST', '/properties', { token: landlordToken, body: listing(city, overrides) });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.id;
  const photo = await upload(landlordToken, `/properties/${id}/media`, PNG, 'p.png', 'image/png');
  assert.equal(photo.status, 201);
  const sub = await call('POST', `/properties/${id}/submit`, {
    token: landlordToken,
    body: { version: created.body.version },
  });
  assert.equal(sub.status, 200);
  const start = await call('POST', `/properties/${id}/review/start`, {
    token: reviewerToken,
    body: { version: sub.body.version },
  });
  const cur = await call('POST', `/properties/${id}/review/approve`, {
    token: reviewerToken,
    body: { version: start.body.version, checklist: FULL_CHECKLIST },
  });
  assert.equal(cur.status, 200);
  return { id, reference: created.body.reference as string };
}

/** Registers a renter and confirms the email, so they can enquire and apply. */
async function confirmedRenter(name: string) {
  const email = uniqueEmail(name);
  const reg = await call('POST', '/auth/register', {
    body: { email, password: PASSWORD, fullName: name, accountType: 'RENTER', phone: uniquePhone() },
  });
  assert.equal(reg.status, 201);
  const code = outbox.lastCodeFor(email, 'EMAIL_VERIFICATION');
  const ok = await call('POST', '/auth/verify-email', { token: reg.body.accessToken, body: { code } });
  assert.equal(ok.status, 200, 'verify ' + JSON.stringify({ code, body: ok.body }));
  return { token: reg.body.accessToken as string, id: reg.body.user.id as string, email };
}

const actors: Record<string, { token: string; id: string }> = {};

before(async () => {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
    shell: true,
  });

  const { createPrismaClient } = await import('../src/shared/prisma/client.js');
  const { runSeed } = await import('../src/seed/seed.js');
  prisma = createPrismaClient(TEST_DATABASE_URL);
  await runSeed(prisma, { bootstrapEmail: ADMIN_EMAIL, bootstrapPassword: ADMIN_PASSWORD });

  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../src/app.module.js');
  const { configureApp } = await import('../src/app.setup.js');
  outbox = (await import('../src/shared/notifications/notification.service.js')).memoryOutbox;

  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app, { swagger: false });
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  baseUrl = `http://127.0.0.1:${address.port}`;

  const admin = await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const adminToken = admin.body.accessToken as string;
  const staffRoles: [string, string[]][] = [
    ['landlord', []],
    ['ops', ['OPS_MANAGER']],
    ['coordinator', ['VIEWING_COORDINATOR']],
  ];
  for (const [key, roleKeys] of staffRoles) {
    if (roleKeys.length === 0) {
      const reg = await call('POST', '/auth/register', {
        body: {
          email: uniqueEmail(key),
          password: PASSWORD,
          fullName: `Landlord ${key}`,
          accountType: 'LANDLORD',
        },
      });
      actors[key] = { token: reg.body.accessToken, id: reg.body.user.id };
      continue;
    }
    const email = uniqueEmail(key);
    const created = await call('POST', '/admin/staff', {
      token: adminToken,
      body: { email, fullName: `Staff ${key}`, password: PASSWORD, roleKeys },
    });
    assert.equal(created.status, 201);
    const login = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    actors[key] = { token: login.body.accessToken, id: created.body.id };
  }
  actors.admin = { token: adminToken, id: admin.body.user.id };
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  rmSync(MEDIA_DIR, { recursive: true, force: true });
});

describe('saved homes', () => {
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;
  let homeId: string;

  before(async () => {
    renter = await confirmedRenter('Saver');
    const home = await approvedListing(actors.landlord.token, actors.ops.token, `Save-${uniqueSuffix()}`);
    homeId = home.id;
  });

  test('a renter saves an approved home and sees it in their list', async () => {
    const save = await call('POST', `/properties/${homeId}/save`, { token: renter.token });
    assert.equal(save.status, 200);
    const list = await call('GET', '/renters/me/saved', { token: renter.token });
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 1);
    assert.equal(list.body.items[0].property.id, homeId);
  });

  test('saving twice is harmless', async () => {
    await call('POST', `/properties/${homeId}/save`, { token: renter.token });
    const list = await call('GET', '/renters/me/saved', { token: renter.token });
    assert.equal(list.body.total, 1);
  });

  test('unsaving removes it', async () => {
    const del = await call('DELETE', `/properties/${homeId}/save`, { token: renter.token });
    assert.equal(del.status, 204);
    assert.equal((await call('GET', '/renters/me/saved', { token: renter.token })).body.total, 0);
  });

  test('a home that is not approved cannot be saved', async () => {
    const draft = await call('POST', '/properties', {
      token: actors.landlord.token,
      body: listing(`Draft-${uniqueSuffix()}`),
    });
    const res = await call('POST', `/properties/${draft.body.id}/save`, { token: renter.token });
    assert.equal(res.status, 404);
  });

  test('saved homes are private to their owner', async () => {
    await call('POST', `/properties/${homeId}/save`, { token: renter.token });
    const other = await confirmedRenter('Other');
    assert.equal((await call('GET', '/renters/me/saved', { token: other.token })).body.total, 0);
  });
});

describe('passport and preferences', () => {
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;

  before(async () => {
    renter = await confirmedRenter('Passport');
  });

  test('a new renter has an incomplete passport listing everything missing', async () => {
    const res = await call('GET', '/renters/me/passport', { token: renter.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.completeness.complete, false);
    assert.equal(res.body.completeness.missing.length, 4);
  });

  test('preferences reject an unknown amenity and an inverted budget', async () => {
    const amenity = await call('PUT', '/renters/me/preferences', {
      token: renter.token,
      body: { requiredAmenityKeys: ['helipad'] },
    });
    assert.equal(amenity.status, 400);
    assert.match(JSON.stringify(amenity.body), /Unknown amenity: helipad/);

    const budget = await call('PUT', '/renters/me/preferences', {
      token: renter.token,
      body: { budgetMin: '20000', budgetMax: '10000' },
    });
    assert.equal(budget.status, 400);
  });

  test('preferences are saved and read back in ETB', async () => {
    const res = await call('PUT', '/renters/me/preferences', {
      token: renter.token,
      body: {
        preferredCities: ['Addis Ababa'],
        preferredNeighborhoods: ['Bole'],
        budgetMin: '8000',
        budgetMax: '20000',
        propertyTypes: ['APARTMENT'],
        minBedrooms: 2,
        requiredAmenityKeys: ['parking'],
        needsWater: true,
        expectedMoveInDate: '2027-02-01',
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.budgetMax, '20000.00');

    const read = await call('GET', '/renters/me/preferences', { token: renter.token });
    assert.deepEqual(read.body.preferredNeighborhoods, ['Bole']);
    assert.equal(read.body.expectedMoveInDate, '2027-02-01');
  });

  test('updating the profile sets household size and completes two passport items', async () => {
    const profile = await call('PATCH', '/renters/me', { token: renter.token, body: { householdSize: 4 } });
    assert.equal(profile.status, 200);
    const passport = await call('GET', '/renters/me/passport', { token: renter.token });
    assert.equal(passport.body.profile.householdSize, 4);
    assert.ok(!passport.body.completeness.missing.includes('household size'));
    assert.ok(!passport.body.completeness.missing.includes('expected move-in date'));
  });

  test('the passport is complete once an identity document is uploaded', async () => {
    const up = await upload(renter.token, '/renters/me/documents', PDF, 'id.pdf', 'application/pdf', {
      kind: 'IDENTITY_CARD',
    });
    assert.equal(up.status, 201);
    const passport = await call('GET', '/renters/me/passport', { token: renter.token });
    assert.equal(passport.body.completeness.complete, true);
    assert.equal(passport.body.completeness.percent, 100);
  });
});

describe('matching', () => {
  const city = `Match-${uniqueSuffix()}`;
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;
  let fitsId: string;
  let otherCityId: string;

  before(async () => {
    renter = await confirmedRenter('Matcher');
    const fits = await approvedListing(actors.landlord.token, actors.ops.token, city, {
      monthlyRent: '12000',
      amenityKeys: ['parking'],
    });
    fitsId = fits.id;
    const other = await approvedListing(actors.landlord.token, actors.ops.token, `${city}-far`, {
      monthlyRent: '12000',
    });
    otherCityId = other.id;
    const expensive = await approvedListing(actors.landlord.token, actors.ops.token, city, {
      monthlyRent: '90000',
    });
    void expensive;

    await call('PUT', '/renters/me/preferences', {
      token: renter.token,
      body: {
        preferredCities: [city],
        budgetMax: '20000',
        minBedrooms: 2,
        preferredNeighborhoods: ['Bole'],
        requiredAmenityKeys: ['parking'],
      },
    });
  });

  test('matches list only homes that meet the hard requirements, best first, with reasons', async () => {
    const res = await call('GET', '/renters/me/matches?limit=10', { token: renter.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.hasPreferences, true);
    const ids = res.body.items.map((i: Json) => i.property.id);
    assert.ok(ids.includes(fitsId), 'the matching home is included');
    assert.ok(!ids.includes(otherCityId), 'a home in another city is excluded');
    const match = res.body.items.find((i: Json) => i.property.id === fitsId).match;
    assert.equal(match.percent, 100);
    assert.ok(match.reasons.some((r: string) => /neighbourhood/.test(r)));
    assert.ok(match.reasons.some((r: string) => /2-bedroom/.test(r)));
  });

  test('a home above the budget is never shown as a match', async () => {
    const res = await call('GET', '/renters/me/matches?limit=50', { token: renter.token });
    assert.ok(
      res.body.items.every(
        (i: Json) =>
          i.property.monthlyRent === '12000.00' || Number(i.property.monthlyRent.replace(/,/g, '')) <= 20000,
      ),
    );
  });
});

describe('enquiries', () => {
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;
  let homeId: string;

  before(async () => {
    renter = await confirmedRenter('Enquirer');
    homeId = (await approvedListing(actors.landlord.token, actors.ops.token, `Enq-${uniqueSuffix()}`)).id;
  });

  test('an unconfirmed account cannot enquire', async () => {
    const email = uniqueEmail('unconfirmed');
    const reg = await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Not Yet', accountType: 'RENTER' },
    });
    const res = await call('POST', `/properties/${homeId}/inquiries`, {
      token: reg.body.accessToken,
      body: { message: 'Is this still available for a viewing?' },
    });
    assert.equal(res.status, 403);
  });

  test('a short enquiry is refused; a proper one is recorded as new', async () => {
    const short = await call('POST', `/properties/${homeId}/inquiries`, {
      token: renter.token,
      body: { message: 'hi' },
    });
    assert.equal(short.status, 400);

    const ok = await call('POST', `/properties/${homeId}/inquiries`, {
      token: renter.token,
      body: { message: 'Is this still available for a viewing this weekend?' },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.status, 'NEW');

    const mine = await call('GET', '/renters/me/inquiries', { token: renter.token });
    assert.equal(mine.body.total, 1);
  });

  test('a viewing coordinator sees and updates the enquiry; a renter cannot', async () => {
    const queue = await call('GET', '/admin/inquiries?status=NEW', { token: actors.coordinator.token });
    assert.equal(queue.status, 200);
    const inquiry = queue.body.items.find((i: Json) => i.renter.email === renter.email);
    assert.ok(inquiry, 'the enquiry is in the queue');
    assert.equal(inquiry.renter.email, renter.email);

    const denied = await call('GET', '/admin/inquiries', { token: renter.token });
    assert.equal(denied.status, 403);

    const updated = await call('PATCH', `/admin/inquiries/${inquiry.id}`, {
      token: actors.coordinator.token,
      body: { status: 'CONTACTED', staffNote: 'Called the landlord.' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.status, 'CONTACTED');
  });
});

describe('documents', () => {
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;
  let other: Awaited<ReturnType<typeof confirmedRenter>>;
  let docId: string;

  before(async () => {
    renter = await confirmedRenter('Docs');
    other = await confirmedRenter('Nosy');
  });

  test('a file that is not a PDF or image is refused, whatever its name', async () => {
    const res = await upload(
      renter.token,
      '/renters/me/documents',
      Buffer.from('<script>alert(1)</script>'),
      'id.pdf',
      'application/pdf',
      { kind: 'IDENTITY_CARD' },
    );
    assert.equal(res.status, 400);
  });

  test('an unknown document kind is refused', async () => {
    const res = await upload(renter.token, '/renters/me/documents', PDF, 'x.pdf', 'application/pdf', {
      kind: 'DRIVING_LICENCE',
    });
    assert.equal(res.status, 400);
  });

  test('a PDF is stored and listed as uploaded', async () => {
    const res = await upload(renter.token, '/renters/me/documents', PDF, 'letter.pdf', 'application/pdf', {
      kind: 'EMPLOYMENT_LETTER',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'UPLOADED');
    assert.equal(res.body.mimeType, 'application/pdf');
    docId = res.body.id;
  });

  test('only the owner and document reviewers can open a document', async () => {
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/renters/me/documents/${docId}/file`, {
          headers: { authorization: `Bearer ${renter.token}` },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/renters/me/documents/${docId}/file`, {
          headers: { authorization: `Bearer ${other.token}` },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/admin/renter-documents/${docId}/file`, {
          headers: { authorization: `Bearer ${actors.ops.token}` },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/admin/renter-documents/${docId}/file`, {
          headers: { authorization: `Bearer ${actors.coordinator.token}` },
        })
      ).status,
      403,
    );
  });

  test('rejecting a document needs a reason', async () => {
    const res = await call('POST', `/admin/renter-documents/${docId}/decision`, {
      token: actors.ops.token,
      body: { decision: 'REJECT' },
    });
    assert.equal(res.status, 400);
  });

  test('a reviewer rejects with a reason; the renter sees it; a second decision is refused', async () => {
    const res = await call('POST', `/admin/renter-documents/${docId}/decision`, {
      token: actors.ops.token,
      body: { decision: 'REJECT', note: 'The letter is older than three months.' },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'REJECTED');
    assert.equal(res.body.decisionNote, 'The letter is older than three months.');

    const again = await call('POST', `/admin/renter-documents/${docId}/decision`, {
      token: actors.ops.token,
      body: { decision: 'VERIFY' },
    });
    assert.equal(again.status, 409);
  });

  test('a rejected document can be deleted; a verified one cannot', async () => {
    const del = await call('DELETE', `/renters/me/documents/${docId}`, { token: renter.token });
    assert.equal(del.status, 204);

    const up = await upload(renter.token, '/renters/me/documents', PDF, 'bank.pdf', 'application/pdf', {
      kind: 'BANK_STATEMENT',
    });
    const verify = await call('POST', `/admin/renter-documents/${up.body.id}/decision`, {
      token: actors.ops.token,
      body: { decision: 'VERIFY' },
    });
    assert.equal(verify.body.status, 'VERIFIED');
    const blocked = await call('DELETE', `/renters/me/documents/${up.body.id}`, { token: renter.token });
    assert.equal(blocked.status, 409);
  });
});

describe('applications', () => {
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;
  let homeId: string;
  let appId: string;

  before(async () => {
    renter = await confirmedRenter('Applicant');
    homeId = (await approvedListing(actors.landlord.token, actors.ops.token, `App-${uniqueSuffix()}`)).id;
  });

  test('an unconfirmed account cannot apply', async () => {
    const email = uniqueEmail('apply-unconfirmed');
    const reg = await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Not Yet', accountType: 'RENTER' },
    });
    const res = await call('POST', `/properties/${homeId}/applications`, {
      token: reg.body.accessToken,
      body: {},
    });
    assert.equal(res.status, 403);
  });

  test('a confirmed renter applies; the application starts as submitted', async () => {
    const res = await call('POST', `/properties/${homeId}/applications`, {
      token: renter.token,
      body: { message: 'I can move in next month.' },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'SUBMITTED');
    appId = res.body.id;
  });

  test('a second open application for the same home is refused', async () => {
    const res = await call('POST', `/properties/${homeId}/applications`, { token: renter.token, body: {} });
    assert.equal(res.status, 409);
  });

  test('a renter cannot apply to a home that is not approved', async () => {
    const draft = await call('POST', '/properties', {
      token: actors.landlord.token,
      body: listing(`Hid-${uniqueSuffix()}`),
    });
    const res = await call('POST', `/properties/${draft.body.id}/applications`, {
      token: renter.token,
      body: {},
    });
    assert.equal(res.status, 404);
  });

  test('a viewing coordinator cannot move applications along', async () => {
    const res = await call('POST', `/admin/applications/${appId}/transition`, {
      token: actors.coordinator.token,
      body: { action: 'START_REVIEW' },
    });
    assert.equal(res.status, 403);
  });

  test('a reviewer cannot accept before review; requesting information needs a note', async () => {
    const early = await call('POST', `/admin/applications/${appId}/transition`, {
      token: actors.ops.token,
      body: { action: 'ACCEPT' },
    });
    assert.equal(early.status, 409);

    const noNote = await call('POST', `/admin/applications/${appId}/transition`, {
      token: actors.ops.token,
      body: { action: 'START_REVIEW' },
    });
    assert.equal(noNote.body.status, 'UNDER_REVIEW');

    const short = await call('POST', `/admin/applications/${appId}/transition`, {
      token: actors.ops.token,
      body: { action: 'REQUEST_INFO', note: 'more' },
    });
    assert.equal(short.status, 400);
  });

  test('information is requested, the renter responds, and the review continues', async () => {
    const asked = await call('POST', `/admin/applications/${appId}/transition`, {
      token: actors.ops.token,
      body: { action: 'REQUEST_INFO', note: 'Please upload a bank statement for the last three months.' },
    });
    assert.equal(asked.body.status, 'INFO_REQUESTED');

    const tracking = await call('GET', `/renters/me/applications/${appId}`, { token: renter.token });
    assert.equal(tracking.body.status, 'INFO_REQUESTED');
    assert.equal(tracking.body.isOpen, true);
    assert.equal(tracking.body.timeline.length, 3, 'submitted, under review, info requested');

    const responded = await call('POST', `/renters/me/applications/${appId}/respond`, {
      token: renter.token,
      body: { note: 'Uploaded the bank statement today.' },
    });
    assert.equal(responded.body.status, 'UNDER_REVIEW');
  });

  test('the reviewer accepts the application; the renter can no longer withdraw it', async () => {
    const accepted = await call('POST', `/admin/applications/${appId}/transition`, {
      token: actors.ops.token,
      body: { action: 'ACCEPT' },
    });
    assert.equal(accepted.body.status, 'ACCEPTED');

    const withdraw = await call('POST', `/renters/me/applications/${appId}/withdraw`, {
      token: renter.token,
      body: {},
    });
    assert.equal(withdraw.status, 409);

    const tracking = await call('GET', `/renters/me/applications/${appId}`, { token: renter.token });
    assert.equal(tracking.body.isOpen, false);
    assert.ok(tracking.body.decidedAt);
  });

  test('a renter can withdraw an application that is still open', async () => {
    const other = await approvedListing(
      actors.landlord.token,
      actors.ops.token,
      `Withdraw-${uniqueSuffix()}`,
    );
    const applied = await call('POST', `/properties/${other.id}/applications`, {
      token: renter.token,
      body: {},
    });
    const res = await call('POST', `/renters/me/applications/${applied.body.id}/withdraw`, {
      token: renter.token,
      body: { note: 'Found another place.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'WITHDRAWN');
  });

  test('the staff queue lists open applications with the renter contact details', async () => {
    const other = await approvedListing(actors.landlord.token, actors.ops.token, `Queue-${uniqueSuffix()}`);
    await call('POST', `/properties/${other.id}/applications`, { token: renter.token, body: {} });
    const queue = await call('GET', '/admin/applications', { token: actors.ops.token });
    assert.equal(queue.status, 200);
    assert.ok(
      queue.body.items.every((i: Json) => ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'].includes(i.status)),
    );
    assert.ok(queue.body.items.some((i: Json) => i.renter.email === renter.email));
  });

  test('transitions are audited', async () => {
    const rows = await prisma.auditLog.findMany({
      where: { entityId: appId, action: 'APPLICATION_ACCEPTED' },
    });
    assert.equal(rows.length, 1);
  });
});
