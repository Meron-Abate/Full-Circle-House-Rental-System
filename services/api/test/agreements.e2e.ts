/**
 * End-to-end tests for negotiation, rental agreements, signing, payments and handover.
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
const MEDIA_DIR = mkdtempSync(path.join(os.tmpdir(), 'hrp-e2e-agreements-'));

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
const PDF = Buffer.from('%PDF-1.4\n% scan\n%%EOF\n');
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
  const isJson = res.headers.get('content-type')?.includes('json');
  return {
    status: res.status,
    body: (text && isJson ? JSON.parse(text) : {}) as Json,
    text,
    headers: res.headers,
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

async function approvedListing(landlordToken: string, reviewerToken: string, city: string) {
  const created = await call('POST', '/properties', {
    token: landlordToken,
    body: {
      title: 'Agreement test flat',
      description: 'Two bedrooms, parking and a generator.',
      type: 'APARTMENT',
      bedrooms: 2,
      bathrooms: 1,
      furnishing: 'UNFURNISHED',
      monthlyRent: '15000',
      advance: '30000',
      location: {
        city,
        neighborhood: 'Bole',
        landmark: 'Near <b>the bakery</b>',
        latitude: 8.99,
        longitude: 38.78,
      },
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

async function confirmedUser(prefix: string, fullName: string, accountType: 'RENTER' | 'LANDLORD') {
  const email = uniqueEmail(prefix);
  const reg = await call('POST', '/auth/register', {
    body: { email, password: PASSWORD, fullName, accountType, phone: uniquePhone() },
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  const code = outbox.lastCodeFor(email, 'EMAIL_VERIFICATION');
  await call('POST', '/auth/verify-email', { token: reg.body.accessToken, body: { code } });
  return { token: reg.body.accessToken as string, id: reg.body.user.id as string, fullName };
}

/** Puts a renter and a listing into an ACCEPTED application, ready for negotiation. */
async function acceptedApplication(city: string) {
  const home = await approvedListing(actors.landlord.token, actors.ops.token, city);
  const renter = await confirmedUser('ren', 'Hiwot Tesfaye', 'RENTER');
  const applied = await call('POST', `/properties/${home.id}/applications`, {
    token: renter.token,
    body: { message: 'I can move in next month.' },
  });
  assert.equal(applied.status, 201);
  const appId = applied.body.id as string;
  await call('POST', `/admin/applications/${appId}/transition`, {
    token: actors.ops.token,
    body: { action: 'START_REVIEW' },
  });
  const accepted = await call('POST', `/admin/applications/${appId}/transition`, {
    token: actors.ops.token,
    body: { action: 'ACCEPT' },
  });
  assert.equal(accepted.body.status, 'ACCEPTED');
  return { home, renter, appId };
}

const actors: Record<string, { token: string; id: string; fullName?: string }> = {};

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
  const ops = uniqueEmail('ops');
  const created = await call('POST', '/admin/staff', {
    token: admin.body.accessToken,
    body: { email: ops, fullName: 'Staff Ops', password: PASSWORD, roleKeys: ['OPS_MANAGER'] },
  });
  assert.equal(created.status, 201);
  const login = await call('POST', '/auth/login', { body: { email: ops, password: PASSWORD } });
  actors.ops = { token: login.body.accessToken, id: created.body.id };
  const coord = uniqueEmail('coord');
  const c2 = await call('POST', '/admin/staff', {
    token: admin.body.accessToken,
    body: { email: coord, fullName: 'Staff Coord', password: PASSWORD, roleKeys: ['VIEWING_COORDINATOR'] },
  });
  const l2 = await call('POST', '/auth/login', { body: { email: coord, password: PASSWORD } });
  actors.coordinator = { token: l2.body.accessToken, id: c2.body.id };
  const landlord = await confirmedUser('landlord', 'Abebe Kebede', 'LANDLORD');
  actors.landlord = landlord;
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  rmSync(MEDIA_DIR, { recursive: true, force: true });
});

describe('negotiation', () => {
  let flow: Awaited<ReturnType<typeof acceptedApplication>>;
  let other: Awaited<ReturnType<typeof confirmedUser>>;

  before(async () => {
    flow = await acceptedApplication(`Neg-${uniqueSuffix()}`);
    other = await confirmedUser('other', 'Someone Else', 'RENTER');
  });

  test('the landlord, renter and team can read the thread; another renter cannot', async () => {
    assert.equal(
      (await call('GET', `/negotiations/${flow.appId}`, { token: flow.renter.token })).status,
      200,
    );
    assert.equal(
      (await call('GET', `/negotiations/${flow.appId}`, { token: actors.landlord.token })).status,
      200,
    );
    assert.equal((await call('GET', `/negotiations/${flow.appId}`, { token: actors.ops.token })).status, 200);
    assert.equal((await call('GET', `/negotiations/${flow.appId}`, { token: other.token })).status, 404);
  });

  test('a message is posted and shows the author by first name', async () => {
    assert.equal(
      (
        await call('POST', `/negotiations/${flow.appId}/messages`, {
          token: flow.renter.token,
          body: { body: '' },
        })
      ).status,
      400,
    );
    const posted = await call('POST', `/negotiations/${flow.appId}/messages`, {
      token: flow.renter.token,
      body: { body: 'Could we discuss the advance?' },
    });
    assert.equal(posted.status, 201);
    const thread = await call('GET', `/negotiations/${flow.appId}`, { token: actors.landlord.token });
    const entry = thread.body.entries.find((e: Json) => e.body === 'Could we discuss the advance?');
    assert.equal(entry.authorName, 'Hiwot');
    assert.equal(entry.authorRole, 'RENTER');
  });

  test('an offer is answered by the other party only', async () => {
    const offer = await call('POST', `/negotiations/${flow.appId}/offers`, {
      token: flow.renter.token,
      body: { rent: '13000', months: 12, note: 'Happy to commit for a year.' },
    });
    assert.equal(offer.status, 201);
    const own = await call('POST', `/negotiations/${flow.appId}/offers/${offer.body.id}/respond`, {
      token: flow.renter.token,
      body: { accept: true },
    });
    assert.equal(own.status, 403);
    const team = await call('POST', `/negotiations/${flow.appId}/offers/${offer.body.id}/respond`, {
      token: actors.ops.token,
      body: { accept: true },
    });
    assert.equal(team.status, 403);
    const ok = await call('POST', `/negotiations/${flow.appId}/offers/${offer.body.id}/respond`, {
      token: actors.landlord.token,
      body: { accept: true },
    });
    assert.equal(ok.body.status, 'ACCEPTED');
    const again = await call('POST', `/negotiations/${flow.appId}/offers/${offer.body.id}/respond`, {
      token: actors.landlord.token,
      body: { accept: false },
    });
    assert.equal(again.status, 409);
  });

  test('a landlord counter-offer can be rejected; an empty offer is refused', async () => {
    assert.equal(
      (await call('POST', `/negotiations/${flow.appId}/offers`, { token: actors.landlord.token, body: {} }))
        .status,
      400,
    );
    const counter = await call('POST', `/negotiations/${flow.appId}/offers`, {
      token: actors.landlord.token,
      body: { advance: '30000' },
    });
    const rejected = await call('POST', `/negotiations/${flow.appId}/offers/${counter.body.id}/respond`, {
      token: flow.renter.token,
      body: { accept: false },
    });
    assert.equal(rejected.body.status, 'REJECTED');
  });
});

describe('agreement: preparation and terms', () => {
  let flow: Awaited<ReturnType<typeof acceptedApplication>>;
  let agreementId: string;

  before(async () => {
    flow = await acceptedApplication(`Agr-${uniqueSuffix()}`);
    await call('POST', `/negotiations/${flow.appId}/offers`, {
      token: flow.renter.token,
      body: { rent: '13000', months: 12 },
    });
    const offers = await call('GET', `/negotiations/${flow.appId}`, { token: actors.landlord.token });
    const offer = offers.body.entries.find((e: Json) => e.kind === 'OFFER');
    await call('POST', `/negotiations/${flow.appId}/offers/${offer.id}/respond`, {
      token: actors.landlord.token,
      body: { accept: true },
    });
  });

  test('only the team can prepare an agreement, and only once per accepted application', async () => {
    assert.equal(
      (await call('POST', `/agreements/from-application/${flow.appId}`, { token: flow.renter.token })).status,
      403,
    );
    const created = await call('POST', `/agreements/from-application/${flow.appId}`, {
      token: actors.ops.token,
    });
    assert.equal(created.status, 201);
    assert.match(created.body.reference, /^AG-\d{6}$/);
    agreementId = created.body.id;
    assert.equal(
      (await call('POST', `/agreements/from-application/${flow.appId}`, { token: actors.ops.token })).status,
      409,
    );
  });

  test('the agreement starts from the accepted offer; the first version is recorded', async () => {
    const a = await call('GET', `/agreements/${agreementId}`, { token: flow.renter.token });
    assert.equal(a.body.status, 'DRAFTING');
    assert.equal(a.body.version, 1);
    assert.equal(a.body.terms.monthlyRent, '13000.00', 'the accepted offer sets the rent');
    assert.equal(a.body.terms.leaseMonths, 12);
    assert.equal(a.body.advance.expected, '30000.00', 'the advance is the listing figure');
    assert.equal(a.body.parties.renter, 'Hiwot Tesfaye', 'a renter sees their own full name');
    assert.equal(a.body.parties.landlord, 'Abebe', 'the landlord is shown by first name to the renter');
  });

  test('submitting incomplete terms lists what is missing', async () => {
    const res = await call('POST', `/agreements/${agreementId}/submit`, { token: actors.ops.token });
    assert.equal(res.status, 400);
    assert.ok(res.body.details.missing.includes('start date'));
    assert.ok(res.body.details.missing.includes('payment terms'));
  });

  test('the team completes the terms; each change is a new version with a reason', async () => {
    const res = await call('PUT', `/agreements/${agreementId}/terms`, {
      token: actors.ops.token,
      body: {
        startDate: '2027-02-01',
        paymentTerms: 'Rent is paid monthly in advance, by the 5th.',
        responsibilities: 'The landlord keeps the structure in repair. The renter keeps the home clean.',
        terminationTerms: 'Either party may end the lease with two months written notice.',
        reason: 'Completed the standard terms.',
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.version, 2);
    assert.equal(res.body.versions.length, 2);
    assert.deepEqual(res.body.missingTerms, []);
  });

  test('the agreement text is HTML, escapes user text, and says it is a draft pending legal review', async () => {
    const doc = await call('GET', `/agreements/${agreementId}/document`, { token: flow.renter.token });
    assert.equal(doc.status, 200);
    assert.match(String(doc.headers.get('content-type')), /text\/html/);
    assert.match(String(doc.headers.get('content-security-policy')), /sandbox/);
    assert.match(doc.text, /Draft for review/);
    assert.match(doc.text, /ETB 13,000/);
    assert.equal(doc.text.includes('<b>the bakery</b>'), false, 'listing text is escaped');
    assert.ok(doc.text.includes('Near &lt;b&gt;'), 'landmark is escaped, not dropped');
  });

  test('a stranger cannot read the document; the renter can read an older version', async () => {
    const stranger = await confirmedUser('stranger', 'Not Involved', 'RENTER');
    assert.equal(
      (await call('GET', `/agreements/${agreementId}/document`, { token: stranger.token })).status,
      404,
    );
    assert.equal(
      (await call('GET', `/agreements/${agreementId}/document?version=1`, { token: flow.renter.token }))
        .status,
      200,
    );
  });

  test('submitted for review, a further change sends it back to drafting', async () => {
    assert.equal(
      (await call('POST', `/agreements/${agreementId}/submit`, { token: actors.ops.token })).body.status,
      'UNDER_REVIEW',
    );
    const changed = await call('PUT', `/agreements/${agreementId}/terms`, {
      token: actors.ops.token,
      body: { leaseMonths: 6, reason: 'Renter asked for six months.' },
    });
    assert.equal(changed.body.status, 'DRAFTING');
    assert.equal(changed.body.version, 3);
  });
});

describe('agreement: approval, signing and activation', () => {
  let flow: Awaited<ReturnType<typeof acceptedApplication>>;
  let agreementId: string;

  before(async () => {
    flow = await acceptedApplication(`Sign-${uniqueSuffix()}`);
    await call('POST', `/negotiations/${flow.appId}/offers`, {
      token: flow.renter.token,
      body: { rent: '14000', months: 12 },
    });
    const offers = await call('GET', `/negotiations/${flow.appId}`, { token: actors.landlord.token });
    await call(
      'POST',
      `/negotiations/${flow.appId}/offers/${offers.body.entries.find((e: Json) => e.kind === 'OFFER').id}/respond`,
      { token: actors.landlord.token, body: { accept: true } },
    );
    agreementId = (
      await call('POST', `/agreements/from-application/${flow.appId}`, { token: actors.ops.token })
    ).body.id;
    await call('PUT', `/agreements/${agreementId}/terms`, {
      token: actors.ops.token,
      body: {
        startDate: '2027-03-01',
        paymentTerms: 'Monthly, in advance.',
        responsibilities: 'Standard responsibilities as set out.',
        terminationTerms: 'Two months notice.',
        reason: 'Standard terms.',
      },
    });
    await call('POST', `/agreements/${agreementId}/submit`, { token: actors.ops.token });
  });

  test('signing is not possible until both parties approve the same version', async () => {
    const early = await call('POST', `/agreements/${agreementId}/sign`, {
      token: flow.renter.token,
      body: { typedName: 'Hiwot Tesfaye' },
    });
    assert.equal(early.status, 409);
    const team = await call('POST', `/agreements/${agreementId}/approve`, { token: actors.ops.token });
    assert.equal(team.status, 403, 'the team does not approve on behalf of a party');
  });

  test('the landlord approves; then the renter approves and the agreement moves to signing', async () => {
    const l = await call('POST', `/agreements/${agreementId}/approve`, { token: actors.landlord.token });
    assert.deepEqual(l.body.approvalsForCurrentVersion, ['LANDLORD']);
    assert.equal(l.body.status, 'UNDER_REVIEW');
    const r = await call('POST', `/agreements/${agreementId}/approve`, { token: flow.renter.token });
    assert.equal(r.body.status, 'SIGNING');
  });

  test("a signature must carry the signer's own name exactly", async () => {
    const wrong = await call('POST', `/agreements/${agreementId}/sign`, {
      token: flow.renter.token,
      body: { typedName: 'Someone Else' },
    });
    assert.equal(wrong.status, 400);
    const ok = await call('POST', `/agreements/${agreementId}/sign`, {
      token: flow.renter.token,
      body: { typedName: 'hiwot tesfaye' },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.status, 'SIGNING', 'not yet fully signed');
  });

  test('the same party cannot sign twice', async () => {
    assert.equal(
      (
        await call('POST', `/agreements/${agreementId}/sign`, {
          token: flow.renter.token,
          body: { typedName: 'Hiwot Tesfaye' },
        })
      ).status,
      409,
    );
  });

  test('the landlord and then the company sign; the agreement is fully signed', async () => {
    await call('POST', `/agreements/${agreementId}/sign`, {
      token: actors.landlord.token,
      body: { typedName: 'Abebe Kebede' },
    });
    const company = await call('POST', `/agreements/${agreementId}/sign`, {
      token: actors.ops.token,
      body: { typedName: 'Staff Ops' },
    });
    assert.equal(company.body.status, 'SIGNED');
  });

  test('once signed, the terms cannot change and no further offer can be made', async () => {
    assert.equal(
      (
        await call('PUT', `/agreements/${agreementId}/terms`, {
          token: actors.ops.token,
          body: { leaseMonths: 3, reason: 'Too late.' },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await call('POST', `/negotiations/${flow.appId}/offers`, {
          token: flow.renter.token,
          body: { rent: '9000' },
        })
      ).status,
      409,
    );
  });

  test('payments: only with the payment permission; duplicate references are refused', async () => {
    const payment = {
      kind: 'ADVANCE',
      amount: '20000',
      paidOn: '2027-02-20',
      method: 'BANK_TRANSFER',
      reference: 'TX-778812',
    };
    assert.equal(
      (await call('POST', `/agreements/${agreementId}/payments`, { token: flow.renter.token, body: payment }))
        .status,
      403,
    );
    const ok = await call('POST', `/agreements/${agreementId}/payments`, {
      token: actors.ops.token,
      body: payment,
    });
    assert.equal(ok.status, 201);
    assert.equal(
      (
        await call('POST', `/agreements/${agreementId}/payments`, {
          token: actors.ops.token,
          body: { ...payment, amount: '5000' },
        })
      ).status,
      409,
    );
    const a = await call('GET', `/agreements/${agreementId}`, { token: actors.ops.token });
    assert.equal(a.body.advance.outstanding, '10000.00', 'advance outstanding after the payment');
  });

  test('handover is recorded by the team; activation needs both parties to confirm', async () => {
    const h = await call('POST', `/agreements/${agreementId}/handover`, {
      token: actors.ops.token,
      body: {
        handoverDate: '2027-03-01',
        keysHandedOver: 2,
        electricityReading: '00123',
        waterReading: '0456',
        notes: 'Walked through together.',
      },
    });
    assert.equal(h.status, 201);
    const landlordFirst = await call('POST', `/agreements/${agreementId}/handover/confirm`, {
      token: actors.landlord.token,
    });
    assert.equal(landlordFirst.body.status, 'SIGNED');
    assert.equal(landlordFirst.body.handover.landlordConfirmed, true);
    const renterLast = await call('POST', `/agreements/${agreementId}/handover/confirm`, {
      token: flow.renter.token,
    });
    assert.equal(renterLast.body.status, 'ACTIVE');
    assert.ok(renterLast.body.activatedAt);
  });

  test('the signed copy can be attached as a PDF; a non-document is refused', async () => {
    const form = new FormData();
    form.append('kind', 'SIGNED_COPY');
    form.append(
      'file',
      new Blob([new Uint8Array(Buffer.from('<script>x</script>'))], { type: 'application/pdf' }),
      'scan.pdf',
    );
    const bad = await fetch(`${baseUrl}/api/v1/agreements/${agreementId}/attachments`, {
      method: 'POST',
      headers: { authorization: `Bearer ${flow.renter.token}` },
      body: form,
    });
    assert.equal(bad.status, 400);

    const good = new FormData();
    good.append('kind', 'SIGNED_COPY');
    good.append('file', new Blob([new Uint8Array(PDF)], { type: 'application/pdf' }), 'scan.pdf');
    const up = await fetch(`${baseUrl}/api/v1/agreements/${agreementId}/attachments`, {
      method: 'POST',
      headers: { authorization: `Bearer ${flow.renter.token}` },
      body: good,
    });
    assert.equal(up.status, 201);
    const { id } = (await up.json()) as { id: string };

    const landlordView = await call('GET', `/agreements/${agreementId}/attachments/${id}/file`, {
      token: actors.landlord.token,
    });
    assert.equal(landlordView.status, 200);
    const stranger = await confirmedUser('nosy', 'Nosy Person', 'RENTER');
    assert.equal(
      (await call('GET', `/agreements/${agreementId}/attachments/${id}/file`, { token: stranger.token }))
        .status,
      404,
    );
  });

  test("the agreement appears in each party's list", async () => {
    const mine = await call('GET', '/agreements/mine', { token: actors.landlord.token });
    assert.ok(mine.body.some((a: Json) => a.id === agreementId));
  });

  test('signing and activation are audited', async () => {
    const rows = await prisma.auditLog.findMany({
      where: {
        entityId: agreementId,
        action: { in: ['AGREEMENT_SIGNED', 'PAYMENT_RECORDED', 'HANDOVER_CONFIRMED'] },
      },
    });
    assert.ok(rows.length >= 4);
  });
});

describe('agreement: cancellation', () => {
  test('the team can cancel an agreement before it is signed, with a reason', async () => {
    const flow = await acceptedApplication(`Cxl-${uniqueSuffix()}`);
    const id = (await call('POST', `/agreements/from-application/${flow.appId}`, { token: actors.ops.token }))
      .body.id;
    assert.equal(
      (await call('POST', `/agreements/${id}/cancel`, { token: actors.ops.token, body: { reason: 'x' } }))
        .status,
      400,
    );
    const res = await call('POST', `/agreements/${id}/cancel`, {
      token: actors.ops.token,
      body: { reason: 'Renter withdrew before signing.' },
    });
    assert.equal(res.body.status, 'CANCELLED');
    assert.equal(res.body.cancelReason, 'Renter withdrew before signing.');
    assert.equal((await call('POST', `/agreements/${id}/submit`, { token: actors.ops.token })).status, 409);
  });
});
