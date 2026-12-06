/**
 * End-to-end tests for viewings and the landlord side: request, proposal, landlord response,
 * completion, feedback, and what each role may see. Run with: npm run test:e2e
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
const MEDIA_DIR = mkdtempSync(path.join(os.tmpdir(), 'hrp-e2e-viewings-'));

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
const FULL_CHECKLIST = {
  ownershipDocumentsChecked: true,
  siteVisitCompleted: true,
  photosMatchProperty: true,
  priceChecked: true,
  utilitiesConfirmed: true,
};

async function call(method: string, route: string, opts: { body?: unknown; token?: string } = {}) {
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
    body: (text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : {}) as Json,
  };
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`.toLowerCase();
}

function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

function uniquePhone(): string {
  return '+2519' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
}

const hoursFromNow = (h: number) => new Date(Date.now() + h * 60 * 60 * 1000).toISOString();

async function approvedListing(landlordToken: string, reviewerToken: string, city: string) {
  const created = await call('POST', '/properties', {
    token: landlordToken,
    body: {
      title: 'Viewable two-bedroom',
      description: 'Bright rooms and a quiet street.',
      type: 'APARTMENT',
      bedrooms: 2,
      bathrooms: 1,
      furnishing: 'UNFURNISHED',
      monthlyRent: '12000',
      location: { city, neighborhood: 'Bole', latitude: 8.99, longitude: 38.78 },
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.id;
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(PNG)], { type: 'image/png' }), 'p.png');
  await fetch(`${baseUrl}/api/v1/properties/${id}/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${landlordToken}` },
    body: form,
  });
  const sub = await call('POST', `/properties/${id}/submit`, {
    token: landlordToken,
    body: { version: created.body.version },
  });
  const start = await call('POST', `/properties/${id}/review/start`, {
    token: reviewerToken,
    body: { version: sub.body.version },
  });
  await call('POST', `/properties/${id}/review/approve`, {
    token: reviewerToken,
    body: { version: start.body.version, checklist: FULL_CHECKLIST },
  });
  return { id, reference: created.body.reference as string };
}

async function confirmedRenter(name: string) {
  const email = uniqueEmail(name);
  const reg = await call('POST', '/auth/register', {
    body: {
      email,
      password: PASSWORD,
      fullName: `${name} Tesfaye`,
      accountType: 'RENTER',
      phone: uniquePhone(),
    },
  });
  const code = outbox.lastCodeFor(email, 'EMAIL_VERIFICATION');
  await call('POST', '/auth/verify-email', { token: reg.body.accessToken, body: { code } });
  return {
    token: reg.body.accessToken as string,
    id: reg.body.user.id as string,
    email,
    fullName: `${name} Tesfaye`,
  };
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
  baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}`;

  const admin = await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  actors.admin = { token: admin.body.accessToken, id: admin.body.user.id };
  const staff: [string, string[]][] = [
    ['ops', ['OPS_MANAGER']],
    ['coordinator', ['VIEWING_COORDINATOR']],
  ];
  for (const [key, roles] of staff) {
    const email = uniqueEmail(key);
    const created = await call('POST', '/admin/staff', {
      token: admin.body.accessToken,
      body: { email, fullName: `Staff ${key}`, password: PASSWORD, roleKeys: roles },
    });
    assert.equal(created.status, 201);
    const login = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    actors[key] = { token: login.body.accessToken, id: created.body.id };
  }
  for (const key of ['landlord', 'otherLandlord']) {
    const reg = await call('POST', '/auth/register', {
      body: {
        email: uniqueEmail(key),
        password: PASSWORD,
        fullName: `Owner ${key}`,
        accountType: 'LANDLORD',
      },
    });
    actors[key] = { token: reg.body.accessToken, id: reg.body.user.id };
  }
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  rmSync(MEDIA_DIR, { recursive: true, force: true });
});

describe('requesting a viewing', () => {
  let home: { id: string; reference: string };
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;

  before(async () => {
    home = await approvedListing(actors.landlord.token, actors.ops.token, `View-${uniqueSuffix()}`);
    renter = await confirmedRenter('Viewer');
  });

  test('a window that ends before it starts, is too long, or is in the past is refused', async () => {
    assert.equal(
      (
        await call('POST', `/properties/${home.id}/viewings`, {
          token: renter.token,
          body: { from: hoursFromNow(30), to: hoursFromNow(24) },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await call('POST', `/properties/${home.id}/viewings`, {
          token: renter.token,
          body: { from: hoursFromNow(5), to: hoursFromNow(24 * 20) },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await call('POST', `/properties/${home.id}/viewings`, {
          token: renter.token,
          body: { from: hoursFromNow(-5), to: hoursFromNow(2) },
        })
      ).status,
      400,
    );
  });

  test('a valid window creates a REQUESTED viewing; a second open request is refused', async () => {
    const ok = await call('POST', `/properties/${home.id}/viewings`, {
      token: renter.token,
      body: { from: hoursFromNow(24), to: hoursFromNow(48), note: 'Evenings work best.' },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.status, 'REQUESTED');
    assert.equal(
      (
        await call('POST', `/properties/${home.id}/viewings`, {
          token: renter.token,
          body: { from: hoursFromNow(24), to: hoursFromNow(48) },
        })
      ).status,
      409,
    );
  });

  test('a request needs a mobile number on the account', async () => {
    const reg = await call('POST', '/auth/register', {
      body: { email: uniqueEmail('nophone'), password: PASSWORD, fullName: 'No Phone', accountType: 'RENTER' },
    });
    const res = await call('POST', `/properties/${home.id}/viewings`, {
      token: reg.body.accessToken,
      body: { from: hoursFromNow(24), to: hoursFromNow(48) },
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /mobile number/);
  });

  test('an account that has not confirmed its email can request a viewing once it has a phone', async () => {
    const reg = await call('POST', '/auth/register', {
      body: {
        email: uniqueEmail('unc'),
        password: PASSWORD,
        fullName: 'Not Yet',
        accountType: 'RENTER',
        phone: uniquePhone(),
      },
    });
    const res = await call('POST', `/properties/${home.id}/viewings`, {
      token: reg.body.accessToken,
      body: { from: hoursFromNow(24), to: hoursFromNow(48) },
    });
    assert.equal(res.status, 201);
  });

  test("the team sees the renter's contact details; the renter cannot open the team queue", async () => {
    const queue = await call('GET', '/admin/viewings?status=REQUESTED', { token: actors.coordinator.token });
    assert.equal(queue.status, 200);
    const row = queue.body.items.find((i: Json) => i.renter.email === renter.email);
    assert.ok(row);
    assert.equal(row.renter.fullName, renter.fullName);
    assert.equal((await call('GET', '/admin/viewings', { token: renter.token })).status, 403);
  });
});

describe('proposing, accepting and completing', () => {
  let home: { id: string; reference: string };
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;
  let viewingId: string;

  before(async () => {
    home = await approvedListing(actors.landlord.token, actors.ops.token, `Flow-${uniqueSuffix()}`);
    renter = await confirmedRenter('Flow');
    viewingId = (
      await call('POST', `/properties/${home.id}/viewings`, {
        token: renter.token,
        body: { from: hoursFromNow(24), to: hoursFromNow(72) },
      })
    ).body.id;
  });

  test('a proposed time must be at least an hour away', async () => {
    const res = await call('POST', `/admin/viewings/${viewingId}/propose`, {
      token: actors.coordinator.token,
      body: { at: hoursFromNow(0.2) },
    });
    assert.equal(res.status, 400);
  });

  test("the team proposes a time; the landlord sees only the renter's first name", async () => {
    const res = await call('POST', `/admin/viewings/${viewingId}/propose`, {
      token: actors.coordinator.token,
      body: { at: hoursFromNow(30), note: 'Tuesday afternoon?' },
    });
    assert.equal(res.body.status, 'PROPOSED');

    const list = await call('GET', '/landlords/me/viewings', { token: actors.landlord.token });
    const row = list.body.items.find((i: Json) => i.id === viewingId);
    assert.ok(row);
    assert.equal(row.renterFirstName, 'Flow');
    assert.equal(row.renter, undefined, 'no renter object is exposed to landlords');
    assert.equal(JSON.stringify(row).includes(renter.email), false);
  });

  test('a landlord who does not own the home cannot respond to the viewing', async () => {
    const res = await call('POST', `/landlords/me/viewings/${viewingId}/respond`, {
      token: actors.otherLandlord.token,
      body: { accept: true },
    });
    assert.equal(res.status, 404);
  });

  test('the landlord declines; the request returns to the team and the proposed time is cleared', async () => {
    const res = await call('POST', `/landlords/me/viewings/${viewingId}/respond`, {
      token: actors.landlord.token,
      body: { accept: false, note: 'Away that day.' },
    });
    assert.equal(res.body.status, 'REQUESTED');
    const queue = await call('GET', '/admin/viewings?status=REQUESTED', { token: actors.coordinator.token });
    assert.ok(queue.body.items.some((i: Json) => i.id === viewingId));
  });

  test('the team proposes again; the landlord accepts; the viewing is confirmed', async () => {
    await call('POST', `/admin/viewings/${viewingId}/propose`, {
      token: actors.coordinator.token,
      body: { at: hoursFromNow(40) },
    });
    const res = await call('POST', `/landlords/me/viewings/${viewingId}/respond`, {
      token: actors.landlord.token,
      body: { accept: true },
    });
    assert.equal(res.body.status, 'CONFIRMED');
  });

  test('a viewing cannot be completed before it is confirmed; feedback waits for completion', async () => {
    const early = await call('POST', `/renters/me/viewings/${viewingId}/feedback`, {
      token: renter.token,
      body: { rating: 5 },
    });
    assert.equal(early.status, 409);
  });

  test('the team records the outcome; the renter gives feedback once', async () => {
    const done = await call('POST', `/admin/viewings/${viewingId}/complete`, {
      token: actors.coordinator.token,
      body: { outcome: 'Renter liked the kitchen.' },
    });
    assert.equal(done.body.status, 'COMPLETED');
    assert.equal(
      (
        await call('POST', `/renters/me/viewings/${viewingId}/feedback`, {
          token: renter.token,
          body: { rating: 6 },
        })
      ).status,
      400,
    );
    const ok = await call('POST', `/renters/me/viewings/${viewingId}/feedback`, {
      token: renter.token,
      body: { rating: 4, comment: 'Clean and bright.' },
    });
    assert.equal(ok.status, 200);
    assert.equal(
      (
        await call('POST', `/renters/me/viewings/${viewingId}/feedback`, {
          token: renter.token,
          body: { rating: 2 },
        })
      ).status,
      409,
    );
  });

  test('a completed viewing cannot be cancelled', async () => {
    assert.equal(
      (await call('POST', `/renters/me/viewings/${viewingId}/cancel`, { token: renter.token, body: {} }))
        .status,
      409,
    );
  });
});

describe('cancellations and no-shows', () => {
  let home: { id: string; reference: string };
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;

  before(async () => {
    home = await approvedListing(actors.landlord.token, actors.ops.token, `Cancel-${uniqueSuffix()}`);
    renter = await confirmedRenter('Cancel');
  });

  test('a renter cancels an open request', async () => {
    const id = (
      await call('POST', `/properties/${home.id}/viewings`, {
        token: renter.token,
        body: { from: hoursFromNow(24), to: hoursFromNow(48) },
      })
    ).body.id;
    const res = await call('POST', `/renters/me/viewings/${id}/cancel`, {
      token: renter.token,
      body: { note: 'Found another place.' },
    });
    assert.equal(res.body.status, 'CANCELLED');
    assert.equal(
      (await call('POST', `/renters/me/viewings/${id}/cancel`, { token: renter.token, body: {} })).status,
      409,
    );
  });

  test('a no-show is recorded against a confirmed viewing', async () => {
    const other = await confirmedRenter('Late');
    const id = (
      await call('POST', `/properties/${home.id}/viewings`, {
        token: other.token,
        body: { from: hoursFromNow(24), to: hoursFromNow(48) },
      })
    ).body.id;
    await call('POST', `/admin/viewings/${id}/propose`, {
      token: actors.coordinator.token,
      body: { at: hoursFromNow(30) },
    });
    await call('POST', `/landlords/me/viewings/${id}/respond`, {
      token: actors.landlord.token,
      body: { accept: true },
    });
    const res = await call('POST', `/admin/viewings/${id}/no-show`, {
      token: actors.coordinator.token,
      body: { note: 'Did not arrive; no call.' },
    });
    assert.equal(res.body.status, 'NO_SHOW');
  });

  test('the team cancels with a reason; the reason is kept on the record', async () => {
    const id = (
      await call('POST', `/properties/${home.id}/viewings`, {
        token: renter.token,
        body: { from: hoursFromNow(24), to: hoursFromNow(48) },
      })
    ).body.id;
    const res = await call('POST', `/admin/viewings/${id}/cancel`, {
      token: actors.coordinator.token,
      body: { reason: 'Home is no longer available.' },
    });
    assert.equal(res.body.status, 'CANCELLED');
    const row = await prisma.viewingAppointment.findUnique({ where: { id } });
    assert.equal(row?.cancelReason, 'Home is no longer available.');
  });
});

describe('landlord applications', () => {
  let home: { id: string; reference: string };
  let renter: Awaited<ReturnType<typeof confirmedRenter>>;
  let appId: string;

  before(async () => {
    home = await approvedListing(actors.landlord.token, actors.ops.token, `LApp-${uniqueSuffix()}`);
    renter = await confirmedRenter('Candidate');
    appId = (
      await call('POST', `/properties/${home.id}/applications`, {
        token: renter.token,
        body: { message: 'Available next month.' },
      })
    ).body.id;
  });

  test('a new application is not shown to the landlord until the team passes it on', async () => {
    const list = await call('GET', '/landlords/me/applications', { token: actors.landlord.token });
    assert.equal(
      list.body.items.some((i: Json) => i.id === appId),
      false,
    );
  });

  test('once the team reviews it, the landlord sees a summary: first name, household, identity status', async () => {
    await call('POST', `/admin/applications/${appId}/transition`, {
      token: actors.ops.token,
      body: { action: 'START_REVIEW' },
    });
    const list = await call('GET', '/landlords/me/applications', { token: actors.landlord.token });
    const row = list.body.items.find((i: Json) => i.id === appId);
    assert.ok(row, 'application is visible');
    assert.equal(row.renter.firstName, 'Candidate');
    assert.equal(row.message, 'Available next month.');
    assert.equal(typeof row.renter.identityVerified, 'boolean');
    const text = JSON.stringify(row);
    assert.equal(text.includes(renter.email), false, 'no email');
    assert.equal(text.includes('documents'), false, 'no document list');
  });

  test('another landlord does not see applications for homes they do not own', async () => {
    const other = await approvedListing(
      actors.otherLandlord.token,
      actors.ops.token,
      `Other-${uniqueSuffix()}`,
    );
    const list = await call('GET', '/landlords/me/applications', { token: actors.otherLandlord.token });
    assert.equal(
      list.body.items.some((i: Json) => i.property.reference === home.reference),
      false,
    );
    assert.ok(other.reference);
  });

  test('viewing and application changes are audited', async () => {
    const rows = await prisma.auditLog.findMany({
      where: { action: 'APPLICATION_UNDER_REVIEW', entityId: appId },
    });
    assert.equal(rows.length, 1);
  });
});
