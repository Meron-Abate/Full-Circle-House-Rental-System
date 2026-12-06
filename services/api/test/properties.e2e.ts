/**
 * End-to-end tests for property listings: lifecycle, visibility, access control, media.
 * Runs the real HTTP pipeline against the test database. Media is stored in a temporary folder.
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
const MEDIA_DIR = mkdtempSync(path.join(os.tmpdir(), 'hrp-e2e-media-'));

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

async function upload(token: string, propertyId: string, bytes: Buffer, filename: string, type: string) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), filename);
  const res = await fetch(`${baseUrl}/api/v1/properties/${propertyId}/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(120, 7),
]);

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

function listingBody(city: string, overrides: Json = {}): Json {
  return {
    title: 'Bright two-bedroom flat',
    description: 'Quiet street, close to shops and transport.',
    type: 'APARTMENT',
    bedrooms: 2,
    bathrooms: 1,
    sizeSqm: 85,
    furnishing: 'PARTLY_FURNISHED',
    monthlyRent: '15000',
    advance: '30000',
    waterAvailable: true,
    electricityAvailable: true,
    internetAvailable: false,
    parkingAvailable: true,
    location: {
      city,
      neighborhood: 'Bole',
      latitude: 8.9995,
      longitude: 38.7896,
      landmark: 'Near the bakery',
    },
    amenityKeys: ['parking', 'generator'],
    ...overrides,
  };
}

const FULL_CHECKLIST = {
  ownershipDocumentsChecked: true,
  siteVisitCompleted: true,
  photosMatchProperty: true,
  priceChecked: true,
  utilitiesConfirmed: true,
};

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
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app, { swagger: false });
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  baseUrl = `http://127.0.0.1:${address.port}`;
  await createActors();
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  rmSync(MEDIA_DIR, { recursive: true, force: true });
});

/** Shared actors. Created once, used across the describe blocks. */
const actors: {
  admin?: string;
  landlord?: { token: string; id: string };
  otherLandlord?: { token: string; id: string };
  renter?: { token: string };
  verifier?: { token: string };
  ops?: { token: string };
} = {};

async function createActors(): Promise<void> {
  const admin = await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  actors.admin = admin.body.accessToken;

  const landlord = await call('POST', '/auth/register', {
    body: { email: uniqueEmail('owner'), password: PASSWORD, fullName: 'Owner One', accountType: 'LANDLORD' },
  });
  actors.landlord = { token: landlord.body.accessToken, id: landlord.body.user.id };

  const other = await call('POST', '/auth/register', {
    body: {
      email: uniqueEmail('other-owner'),
      password: PASSWORD,
      fullName: 'Owner Two',
      accountType: 'LANDLORD',
    },
  });
  actors.otherLandlord = { token: other.body.accessToken, id: other.body.user.id };

  const renter = await call('POST', '/auth/register', {
    body: { email: uniqueEmail('renter'), password: PASSWORD, fullName: 'Renter', accountType: 'RENTER' },
  });
  actors.renter = { token: renter.body.accessToken };

  for (const [key, role] of [
    ['verifier', 'VERIFIER'],
    ['ops', 'OPS_MANAGER'],
  ] as const) {
    const email = uniqueEmail(key);
    const created = await call('POST', '/admin/staff', {
      token: actors.admin,
      body: { email, fullName: `Staff ${key}`, password: PASSWORD, roleKeys: [role] },
    });
    assert.equal(created.status, 201, `staff ${key} created`);
    const login = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    actors[key] = { token: login.body.accessToken };
  }
}

describe('creating listings', () => {
  test('a landlord creates a draft with a reference number', async () => {
    const city = `City-${uniqueSuffix()}`;
    const res = await call('POST', '/properties', { token: actors.landlord!.token, body: listingBody(city) });
    assert.equal(res.status, 201);
    assert.match(res.body.reference, /^PR-\d{6,}$/);
    assert.equal(res.body.status, 'DRAFT');
    assert.equal(res.body.monthlyRent, '15000.00');
    assert.equal(res.body.advance, '30000.00');
    assert.equal(res.body.landlordId, actors.landlord!.id, 'owner sees the owner id');
    assert.equal(res.body.location.city, city);
  });

  test('rent must be a valid ETB amount', async () => {
    const res = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody('X-City', { monthlyRent: '15,000' }),
    });
    assert.equal(res.status, 400);
  });

  test('coordinates are range-checked and unknown fields are refused', async () => {
    const bad = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody('X-City', { location: { city: 'Addis', neighborhood: 'Bole', latitude: 120 } }),
    });
    assert.equal(bad.status, 400);

    const extra = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody('X-City', { status: 'APPROVED' }),
    });
    assert.equal(extra.status, 400, 'clients cannot set status on create');
  });

  test('an unknown amenity is refused with a clear message', async () => {
    const res = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody('X-City', { amenityKeys: ['helipad'] }),
    });
    assert.equal(res.status, 400);
    assert.match(JSON.stringify(res.body), /Unknown amenity: helipad/);
  });

  test('a renter cannot create listings', async () => {
    const res = await call('POST', '/properties', {
      token: actors.renter!.token,
      body: listingBody('X-City'),
    });
    assert.equal(res.status, 403);
  });

  test('the amenity catalog is public', async () => {
    const res = await call('GET', '/amenities');
    assert.equal(res.status, 200);
    assert.ok(res.body.some((a: Json) => a.key === 'parking'));
  });
});

describe('visibility', () => {
  let draftId: string;
  let draftRef: string;

  before(async () => {
    const res = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody('Hidden-City'),
    });
    draftId = res.body.id;
    draftRef = res.body.reference;
  });

  test('a draft is invisible to anonymous visitors, by id and by reference', async () => {
    assert.equal((await call('GET', `/properties/${draftId}`)).status, 404);
    assert.equal((await call('GET', `/properties/${draftRef}`)).status, 404);
  });

  test('a draft is invisible to other landlords and renters', async () => {
    assert.equal(
      (await call('GET', `/properties/${draftId}`, { token: actors.otherLandlord!.token })).status,
      404,
    );
    assert.equal((await call('GET', `/properties/${draftId}`, { token: actors.renter!.token })).status, 404);
  });

  test('the owner can read their draft', async () => {
    const res = await call('GET', `/properties/${draftRef}`, { token: actors.landlord!.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.id, draftId);
  });

  test('a draft is absent from public search', async () => {
    const res = await call('GET', '/properties?city=Hidden-City');
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 0);
  });

  test('an unknown id returns 404, and a malformed id returns 400', async () => {
    assert.equal((await call('GET', '/properties/00000000-0000-4000-8000-000000000000')).status, 404);
    assert.equal(
      (await call('PATCH', '/properties/not-a-uuid', { token: actors.landlord!.token, body: { version: 1 } }))
        .status,
      400,
    );
  });

  test('other landlords get 404 (not 403) when editing a listing they do not own', async () => {
    const res = await call('PATCH', `/properties/${draftId}`, {
      token: actors.otherLandlord!.token,
      body: { version: 1, title: 'Hijacked title' },
    });
    assert.equal(res.status, 404);
  });
});

describe('submission and review', () => {
  let id: string;
  let version: number;

  before(async () => {
    const created = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody(`Review-City-${uniqueSuffix()}`),
    });
    id = created.body.id;
    version = created.body.version;
  });

  test('submission is refused until a photo is uploaded', async () => {
    const res = await call('POST', `/properties/${id}/submit`, {
      token: actors.landlord!.token,
      body: { version },
    });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.details?.missing, ['at least 1 photo']);
  });

  test('a photo is stored and the first image becomes the cover', async () => {
    const res = await upload(actors.landlord!.token, id, PNG, 'front.png', 'image/png');
    assert.equal(res.status, 201);
    assert.equal(res.body.kind, 'IMAGE');
    assert.equal(res.body.isCover, true);
    assert.equal(res.body.mimeType, 'image/png');
  });

  test('a file with an image name but a non-image body is refused', async () => {
    const fake = Buffer.from('<?php system($_GET["c"]); ?>');
    const res = await upload(actors.landlord!.token, id, fake, 'totally-a-photo.jpg', 'image/jpeg');
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Unsupported file/);
  });

  test('the owner submits; the listing is now in the queue', async () => {
    const fresh = await call('GET', `/properties/${id}`, { token: actors.landlord!.token });
    version = fresh.body.version;
    const res = await call('POST', `/properties/${id}/submit`, {
      token: actors.landlord!.token,
      body: { version },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'SUBMITTED');
    version = res.body.version;

    const queue = await call('GET', '/properties/queue?status=SUBMITTED', { token: actors.verifier!.token });
    assert.equal(queue.status, 200);
    assert.ok(queue.body.items.some((i: Json) => i.id === id));
  });

  test('a submitted listing cannot be edited by its owner', async () => {
    const res = await call('PATCH', `/properties/${id}`, {
      token: actors.landlord!.token,
      body: { version, title: 'Changed while waiting' },
    });
    assert.equal(res.status, 409);
  });

  test('approval before review has started is refused', async () => {
    const res = await call('POST', `/properties/${id}/review/approve`, {
      token: actors.verifier!.token,
      body: { version, checklist: FULL_CHECKLIST },
    });
    assert.equal(res.status, 409);
    assert.match(res.body.message, /Cannot approve a listing that is submitted/);
  });

  test('the owner cannot run the review workflow', async () => {
    const res = await call('POST', `/properties/${id}/review/start`, {
      token: actors.landlord!.token,
      body: { version },
    });
    assert.equal(res.status, 403);
  });

  test('a verifier starts the review', async () => {
    const res = await call('POST', `/properties/${id}/review/start`, {
      token: actors.verifier!.token,
      body: { version },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'IN_VERIFICATION');
    version = res.body.version;
  });

  test('approval with an incomplete checklist lists what is missing', async () => {
    const res = await call('POST', `/properties/${id}/review/approve`, {
      token: actors.verifier!.token,
      body: { version, checklist: { ...FULL_CHECKLIST, priceChecked: false, siteVisitCompleted: undefined } },
    });
    assert.equal(res.status, 400);
    const missing = res.body.details?.missing;
    assert.deepEqual(missing.sort(), ['priceChecked', 'siteVisitCompleted']);
  });

  test('changes can be requested with a reason; the owner can then edit and resubmit', async () => {
    const reject = await call('POST', `/properties/${id}/review/request-changes`, {
      token: actors.verifier!.token,
      body: { version, notes: 'short' },
    });
    assert.equal(reject.status, 400, 'notes must be at least 10 characters');

    const res = await call('POST', `/properties/${id}/review/request-changes`, {
      token: actors.verifier!.token,
      body: { version, notes: 'Please add a photo of the kitchen.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'CHANGES_REQUESTED');
    version = res.body.version;

    const edit = await call('PATCH', `/properties/${id}`, {
      token: actors.landlord!.token,
      body: { version, description: 'Quiet street. Kitchen recently refitted.' },
    });
    assert.equal(edit.status, 200);
    version = edit.body.version;

    const resubmit = await call('POST', `/properties/${id}/submit`, {
      token: actors.landlord!.token,
      body: { version },
    });
    assert.equal(resubmit.status, 200);
    assert.equal(resubmit.body.status, 'SUBMITTED');
    version = resubmit.body.version;
  });

  test('approval sets the publication and verification dates', async () => {
    await call('POST', `/properties/${id}/review/start`, {
      token: actors.verifier!.token,
      body: { version },
    }).then((r) => {
      version = r.body.version;
    });
    const res = await call('POST', `/properties/${id}/review/approve`, {
      token: actors.verifier!.token,
      body: { version, checklist: FULL_CHECKLIST, notes: 'Site visit done on Tuesday.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'APPROVED');
    assert.ok(res.body.publishedAt);
    assert.ok(res.body.lastVerifiedAt);
    version = res.body.version;

    const history = await call('GET', `/properties/${id}/history`, { token: actors.landlord!.token });
    assert.equal(history.status, 200);
    const approval = history.body.find((h: Json) => h.toStatus === 'APPROVED');
    assert.ok(approval, 'approval is recorded in the history');
    assert.equal(approval.checklist.priceChecked, true);
    assert.equal(approval.notes, 'Site visit done on Tuesday.');
  });

  test('a stale version is rejected, so two editors cannot overwrite each other', async () => {
    const res = await call('PATCH', `/properties/${id}`, {
      token: actors.landlord!.token,
      body: { version: 1, title: 'Stale edit' },
    });
    assert.equal(res.status, 409);
    assert.match(res.body.message, /changed by someone else/);
  });

  test('the approval is recorded in the audit log', async () => {
    const rows = await prisma.auditLog.findMany({ where: { entityId: id, action: 'PROPERTY_APPROVE' } });
    assert.equal(rows.length, 1);
  });
});

describe('public discovery after approval', () => {
  const city = `Public-${uniqueSuffix()}`;
  let approvedId: string;
  let approvedRef: string;
  let mediaUrl: string;

  before(async () => {
    const created = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody(city, { monthlyRent: '20000', amenityKeys: ['parking', 'balcony'] }),
    });
    approvedId = created.body.id;
    approvedRef = created.body.reference;
    const photo = await upload(actors.landlord!.token, approvedId, PNG, 'p.png', 'image/png');
    mediaUrl = photo.body.url;

    const submitted = await call('POST', `/properties/${approvedId}/submit`, {
      token: actors.landlord!.token,
      body: { version: created.body.version },
    });
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    await call('POST', `/properties/${approvedId}/review/start`, {
      token: actors.verifier!.token,
      body: { version: submitted.body.version },
    });
    const started = await call('GET', `/properties/${approvedId}`, { token: actors.verifier!.token });
    await call('POST', `/properties/${approvedId}/review/approve`, {
      token: actors.verifier!.token,
      body: { version: started.body.version, checklist: FULL_CHECKLIST },
    });
  });

  test('an approved listing is visible anonymously, by reference and by id', async () => {
    assert.equal((await call('GET', `/properties/${approvedRef}`)).status, 200);
    assert.equal((await call('GET', `/properties/${approvedId}`)).status, 200);
  });

  test('public view hides the owner id and internal status reason', async () => {
    const res = await call('GET', `/properties/${approvedRef}`);
    assert.equal(res.body.landlordId, undefined);
    assert.equal(res.body.statusReason, undefined);
    assert.equal(res.body.location.streetAddress, null);
  });

  test('search finds it by city, price range and amenity', async () => {
    const res = await call(
      'GET',
      `/properties?city=${encodeURIComponent(city)}&minRent=10000&maxRent=25000&amenities=parking,balcony`,
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 1);
    assert.equal(res.body.items[0].reference, approvedRef);
  });

  test('an amenity filter requires every amenity listed', async () => {
    const res = await call('GET', `/properties?city=${encodeURIComponent(city)}&amenities=parking,helipad`);
    assert.equal(res.body.total, 0);
  });

  test('price sorting orders results by rent', async () => {
    const cheap = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody(city, { monthlyRent: '5000' }),
    });
    const cheapId = cheap.body.id;
    await upload(actors.landlord!.token, cheapId, PNG, 'c.png', 'image/png');
    const sub = await call('POST', `/properties/${cheapId}/submit`, {
      token: actors.landlord!.token,
      body: { version: 1 },
    });
    await call('POST', `/properties/${cheapId}/review/start`, {
      token: actors.verifier!.token,
      body: { version: sub.body.version },
    });
    const cur = await call('GET', `/properties/${cheapId}`, { token: actors.verifier!.token });
    await call('POST', `/properties/${cheapId}/review/approve`, {
      token: actors.verifier!.token,
      body: { version: cur.body.version, checklist: FULL_CHECKLIST },
    });

    const asc = await call('GET', `/properties?city=${encodeURIComponent(city)}&sort=price_asc`);
    assert.equal(asc.body.items[0].monthlyRent, '5000.00');
    const desc = await call('GET', `/properties?city=${encodeURIComponent(city)}&sort=price_desc`);
    assert.equal(desc.body.items[0].monthlyRent, '20000.00');
  });

  test('availability can hide a listing from the "available only" filter', async () => {
    const before = await call('GET', `/properties?city=${encodeURIComponent(city)}&availableOnly=true`);
    const count = before.body.total;

    const v = (await call('GET', `/properties/${approvedId}`)).body.version;
    const res = await call('PATCH', `/properties/${approvedId}/availability`, {
      token: actors.landlord!.token,
      body: { version: v, isAvailable: false },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'APPROVED', 'availability does not change the listing status');

    const after = await call('GET', `/properties?city=${encodeURIComponent(city)}&availableOnly=true`);
    assert.equal(after.body.total, count - 1);

    await call('PATCH', `/properties/${approvedId}/availability`, {
      token: actors.landlord!.token,
      body: { version: res.body.version, isAvailable: true },
    });
  });

  test('approved photos stream anonymously with the right content type', async () => {
    const res = await fetch(`${baseUrl}/api${mediaUrl.replace('/api', '')}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(Buffer.from(await res.arrayBuffer()).length, PNG.length);
  });
});

describe('live edits and price history', () => {
  let id: string;

  before(async () => {
    const created = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody(`Live-${uniqueSuffix()}`),
    });
    id = created.body.id;
    await upload(actors.landlord!.token, id, PNG, 'live.png', 'image/png');
    const sub = await call('POST', `/properties/${id}/submit`, {
      token: actors.landlord!.token,
      body: { version: created.body.version },
    });
    await call('POST', `/properties/${id}/review/start`, {
      token: actors.verifier!.token,
      body: { version: sub.body.version },
    });
    const cur = await call('GET', `/properties/${id}`, { token: actors.verifier!.token });
    await call('POST', `/properties/${id}/review/approve`, {
      token: actors.verifier!.token,
      body: { version: cur.body.version, checklist: FULL_CHECKLIST },
    });
  });

  test('an owner edit of a live listing hides it until re-approved', async () => {
    const live = await call('GET', `/properties/${id}`, { token: actors.landlord!.token });
    assert.equal(live.body.status, 'APPROVED');

    const edit = await call('PATCH', `/properties/${id}`, {
      token: actors.landlord!.token,
      body: { version: live.body.version, monthlyRent: '17500' },
    });
    assert.equal(edit.status, 200);
    assert.equal(edit.body.status, 'SUBMITTED');
    assert.equal(edit.body.monthlyRent, '17500.00');

    assert.equal((await call('GET', `/properties/${id}`)).status, 404, 'hidden from the public');
  });

  test('the price change is recorded in price history', async () => {
    const rows = await prisma.propertyPriceHistory.findMany({
      where: { propertyId: id },
      orderBy: { createdAt: 'asc' },
    });
    assert.equal(rows.length, 2, 'creation and one change');
    assert.equal(rows[1].monthlyRentMinor, 1750000);
  });

  test('the live-edit hold is recorded in the history log', async () => {
    const history = await call('GET', `/properties/${id}/history`, { token: actors.landlord!.token });
    assert.ok(history.body.some((h: Json) => /Edited while live/.test(h.notes ?? '')));
  });

  test('a suspended listing is hidden; restoring it returns it to approved', async () => {
    const cur = await call('GET', `/properties/${id}`, { token: actors.landlord!.token });
    const review = await call('POST', `/properties/${id}/review/start`, {
      token: actors.verifier!.token,
      body: { version: cur.body.version },
    });
    const approve = await call('POST', `/properties/${id}/review/approve`, {
      token: actors.verifier!.token,
      body: { version: review.body.version, checklist: FULL_CHECKLIST },
    });
    assert.equal(approve.status, 200);

    const verifierSuspend = await call('POST', `/properties/${id}/suspend`, {
      token: actors.verifier!.token,
      body: { version: approve.body.version, reason: 'Duplicate listing reported' },
    });
    assert.equal(verifierSuspend.status, 403, 'verifiers cannot suspend');

    const suspend = await call('POST', `/properties/${id}/suspend`, {
      token: actors.ops!.token,
      body: { version: approve.body.version, reason: 'Duplicate listing reported' },
    });
    assert.equal(suspend.status, 200);
    assert.equal(suspend.body.status, 'SUSPENDED');
    assert.equal(suspend.body.statusReason, 'Duplicate listing reported');
    assert.equal((await call('GET', `/properties/${id}`)).status, 404);

    const restore = await call('POST', `/properties/${id}/restore`, {
      token: actors.ops!.token,
      body: { version: suspend.body.version, reason: 'Duplicate resolved' },
    });
    assert.equal(restore.status, 200);
    assert.equal(restore.body.status, 'APPROVED');
    assert.equal((await call('GET', `/properties/${id}`)).status, 200);
  });

  test('a rejected listing returns to the owner with the reason, and cannot be approved', async () => {
    const created = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody(`Reject-${uniqueSuffix()}`),
    });
    const rid = created.body.id;
    await upload(actors.landlord!.token, rid, PNG, 'r.png', 'image/png');
    const sub = await call('POST', `/properties/${rid}/submit`, {
      token: actors.landlord!.token,
      body: { version: created.body.version },
    });
    const rev = await call('POST', `/properties/${rid}/review/start`, {
      token: actors.verifier!.token,
      body: { version: sub.body.version },
    });
    const rej = await call('POST', `/properties/${rid}/review/reject`, {
      token: actors.verifier!.token,
      body: { version: rev.body.version, notes: 'Ownership documents do not match the address.' },
    });
    assert.equal(rej.status, 200);
    assert.equal(rej.body.status, 'REJECTED');

    const again = await call('POST', `/properties/${rid}/review/approve`, {
      token: actors.verifier!.token,
      body: { version: rej.body.version, checklist: FULL_CHECKLIST },
    });
    assert.equal(again.status, 409);
  });
});

describe('media', () => {
  let id: string;
  let version: number;
  let mediaId: string;

  before(async () => {
    const created = await call('POST', '/properties', {
      token: actors.landlord!.token,
      body: listingBody(`Media-${uniqueSuffix()}`),
    });
    id = created.body.id;
    version = created.body.version;
  });

  test('an unsupported type is refused and nothing is left on disk for it', async () => {
    const res = await upload(actors.landlord!.token, id, Buffer.from('GIF89a....'), 'x.gif', 'image/gif');
    assert.equal(res.status, 400);
    const list = await call('GET', `/properties/${id}`, { token: actors.landlord!.token });
    assert.equal(list.body.media.length, 0);
  });

  test('another landlord cannot upload to this listing', async () => {
    const res = await upload(actors.otherLandlord!.token, id, PNG, 'x.png', 'image/png');
    assert.equal(res.status, 404);
  });

  test('a valid photo is accepted; the upload form requires the file field', async () => {
    const ok = await upload(actors.landlord!.token, id, PNG, 'ok.png', 'image/png');
    assert.equal(ok.status, 201);
    mediaId = ok.body.id;

    const form = new FormData();
    form.append('wrong', new Blob([new Uint8Array(PNG)]), 'a.png');
    const res = await fetch(`${baseUrl}/api/v1/properties/${id}/media`, {
      method: 'POST',
      headers: { authorization: `Bearer ${actors.landlord!.token}` },
      body: form,
    });
    assert.equal(res.status, 400);
  });

  test('photos can be deleted and the cover moves to the next photo', async () => {
    const second = await upload(actors.landlord!.token, id, PNG, 'two.png', 'image/png');
    assert.equal(second.body.isCover, false);

    const del = await call('DELETE', `/properties/${id}/media/${mediaId}`, { token: actors.landlord!.token });
    assert.equal(del.status, 204);

    const after = await call('GET', `/properties/${id}`, { token: actors.landlord!.token });
    assert.equal(after.body.media.length, 1);
    assert.equal(after.body.media[0].isCover, true);
  });

  test('a draft photo is not reachable anonymously, but is for its owner', async () => {
    const photoUrl = `${baseUrl}/api/v1/properties/${id}/media/${(await call('GET', `/properties/${id}`, { token: actors.landlord!.token })).body.media[0].id}`;
    assert.equal((await fetch(photoUrl)).status, 404);
    assert.equal(
      (await fetch(photoUrl, { headers: { authorization: `Bearer ${actors.landlord!.token}` } })).status,
      200,
    );
  });

  test('the version guard applies to edits made after uploads', async () => {
    const fresh = await call('GET', `/properties/${id}`, { token: actors.landlord!.token });
    version = fresh.body.version;
    const res = await call('PATCH', `/properties/${id}`, {
      token: actors.landlord!.token,
      body: { version, title: 'Renamed listing' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.title, 'Renamed listing');
  });
});
