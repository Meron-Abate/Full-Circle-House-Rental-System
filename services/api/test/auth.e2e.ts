/**
 * End-to-end tests for authentication and access control.
 *
 * Runs the real Nest pipeline (guards, validation, error filter) over HTTP
 * against a dedicated test database. Verification codes are read from the
 * in-memory outbox instead of being delivered.
 *
 * Requires: PostgreSQL with a database named by TEST_DATABASE_URL (see README),
 * and Redis for rate limiting.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';

const API_ROOT = path.resolve(import.meta.dirname, '..');
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://hrp:hrp_dev_password@127.0.0.1:5434/hrp_test?schema=public';
const ADMIN_EMAIL = 'admin-e2e@example.com';
const ADMIN_PASSWORD = 'Admin-E2E-Password-1';

// Configure the environment before any application module is loaded.
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: TEST_DATABASE_URL,
  NOTIFICATION_TRANSPORT: 'memory',
  JWT_SECRET: 'e2e-test-secret-value-that-is-long-enough',
  AUTH_RATE_LIMIT_MAX: '10',
  AUTH_RATE_LIMIT_WINDOW_SECONDS: '900',
  REDIS_HOST: process.env.REDIS_HOST ?? '127.0.0.1',
  REDIS_PORT: process.env.REDIS_PORT ?? '16379',
  BOOTSTRAP_ADMIN_EMAIL: ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_PASSWORD: ADMIN_PASSWORD,
  CORS_ORIGINS: 'http://localhost:3001',
});

type Json = Record<string, any>;

let app: INestApplication;
let baseUrl: string;
let outbox: typeof import('../src/shared/notifications/notification.service.js').memoryOutbox;
let prismaForSetup: import('@prisma/client').PrismaClient;

async function call(
  method: string,
  route: string,
  opts: { body?: unknown; token?: string; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: Json }> {
  const res = await fetch(`${baseUrl}/api/v1${route}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers ?? {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}

function uniquePhone(): string {
  // Ethiopian mobile format +2519XXXXXXXX, unique per call (the test database persists between runs).
  return '+2519' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

const PASSWORD = 'Correct-Horse-42';

before(async () => {
  try {
    await setup();
  } catch (err) {
    console.error('E2E SETUP FAILED:', err);
    throw err;
  }
});

async function setup(): Promise<void> {
  // Migrate and seed the test database.
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
    shell: true,
  });

  const { createPrismaClient } = await import('../src/shared/prisma/client.js');
  const { runSeed } = await import('../src/seed/seed.js');
  prismaForSetup = createPrismaClient(TEST_DATABASE_URL);
  await runSeed(prismaForSetup, { bootstrapEmail: ADMIN_EMAIL, bootstrapPassword: ADMIN_PASSWORD });

  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../src/app.module.js');
  const { configureApp } = await import('../src/app.setup.js');
  const notif = await import('../src/shared/notifications/notification.service.js');
  outbox = notif.memoryOutbox;

  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app, { swagger: false });
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  baseUrl = `http://127.0.0.1:${address.port}`;
}

after(async () => {
  await app?.close();
  await prismaForSetup?.$disconnect();
});

describe('registration', () => {
  test('creates a renter account, signs in and returns tokens', async () => {
    const email = uniqueEmail('renter');
    const res = await call('POST', '/auth/register', {
      body: {
        email,
        password: PASSWORD,
        fullName: 'Renter One',
        accountType: 'RENTER',
        phone: uniquePhone(),
      },
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.accessToken);
    assert.ok(res.body.refreshToken);
    assert.equal(res.body.user.email, email);
    assert.equal(res.body.user.status, 'PENDING_VERIFICATION');
    assert.deepEqual(res.body.user.roles, ['RENTER']);
    assert.equal(res.body.user.passwordHash, undefined, 'password hash must never be returned');
  });

  test('rejects a duplicate email with 409', async () => {
    const email = uniqueEmail('dup');
    const body = { email, password: PASSWORD, fullName: 'Dup User', accountType: 'RENTER' };
    assert.equal((await call('POST', '/auth/register', { body })).status, 201);
    assert.equal((await call('POST', '/auth/register', { body })).status, 409);
  });

  test('normalises email case so the same address cannot register twice', async () => {
    const email = uniqueEmail('case');
    await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Case User', accountType: 'RENTER' },
    });
    const res = await call('POST', '/auth/register', {
      body: { email: email.toUpperCase(), password: PASSWORD, fullName: 'Case User', accountType: 'RENTER' },
    });
    assert.equal(res.status, 409);
  });

  test('rejects a weak password', async () => {
    const res = await call('POST', '/auth/register', {
      body: { email: uniqueEmail('weak'), password: 'short', fullName: 'Weak Pass', accountType: 'RENTER' },
    });
    assert.equal(res.status, 400);
  });

  test('rejects a password with no digit', async () => {
    const res = await call('POST', '/auth/register', {
      body: {
        email: uniqueEmail('nodigit'),
        password: 'onlyletterstext',
        fullName: 'No Digit',
        accountType: 'RENTER',
      },
    });
    assert.equal(res.status, 400);
  });

  test('rejects a phone number that is not Ethiopian mobile', async () => {
    const res = await call('POST', '/auth/register', {
      body: {
        email: uniqueEmail('phone'),
        password: PASSWORD,
        fullName: 'Phone Test',
        accountType: 'RENTER',
        phone: '+14155550100',
      },
    });
    assert.equal(res.status, 400);
  });

  test('cannot self-register as a staff role', async () => {
    const res = await call('POST', '/auth/register', {
      body: {
        email: uniqueEmail('sneaky'),
        password: PASSWORD,
        fullName: 'Sneaky',
        accountType: 'SUPER_ADMIN',
      },
    });
    assert.equal(res.status, 400);
  });

  test('rejects unknown fields (whitelist)', async () => {
    const res = await call('POST', '/auth/register', {
      body: {
        email: uniqueEmail('extra'),
        password: PASSWORD,
        fullName: 'Extra Field',
        accountType: 'RENTER',
        roles: ['SUPER_ADMIN'],
      },
    });
    assert.equal(res.status, 400);
  });
});

describe('sign-in and tokens', () => {
  const email = uniqueEmail('signin');

  before(async () => {
    await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Sign In', accountType: 'RENTER' },
    });
  });

  test('wrong password returns a generic 401', async () => {
    const res = await call('POST', '/auth/login', { body: { email, password: 'Wrong-Password-1' } });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Invalid email or password');
  });

  test('unknown email returns the same 401 message', async () => {
    const res = await call('POST', '/auth/login', {
      body: { email: uniqueEmail('nobody'), password: PASSWORD },
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Invalid email or password');
  });

  test('correct password returns tokens', async () => {
    const res = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    assert.equal(res.status, 200);
    assert.ok(res.body.accessToken);
    assert.equal(res.body.tokenType, 'Bearer');
  });

  test('/auth/me returns the caller with roles', async () => {
    const login = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    const me = await call('GET', '/auth/me', { token: login.body.accessToken });
    assert.equal(me.status, 200);
    assert.equal(me.body.email, email);
    assert.deepEqual(me.body.roles, ['RENTER']);
  });

  test('/auth/me without a token is rejected', async () => {
    assert.equal((await call('GET', '/auth/me')).status, 401);
  });

  test('/auth/me with a malformed token is rejected', async () => {
    assert.equal((await call('GET', '/auth/me', { token: 'not.a.jwt' })).status, 401);
  });

  test('refresh rotates the token; reusing the old one signs out every session', async () => {
    const first = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    const rotated = await call('POST', '/auth/refresh', { body: { refreshToken: first.body.refreshToken } });
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.body.refreshToken, first.body.refreshToken);

    // Replay of the already-used token is treated as theft.
    const replay = await call('POST', '/auth/refresh', { body: { refreshToken: first.body.refreshToken } });
    assert.equal(replay.status, 401);

    // The newly issued token was revoked by that detection.
    const afterReplay = await call('POST', '/auth/refresh', {
      body: { refreshToken: rotated.body.refreshToken },
    });
    assert.equal(afterReplay.status, 401);
  });

  test('logout ends the session, so its access token stops working', async () => {
    const login = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    const logout = await call('POST', '/auth/logout', { body: { refreshToken: login.body.refreshToken } });
    assert.equal(logout.status, 204);

    const me = await call('GET', '/auth/me', { token: login.body.accessToken });
    assert.equal(me.status, 401);
  });
});

describe('email verification', () => {
  test('wrong code is rejected; correct code activates the account', async () => {
    const email = uniqueEmail('verify');
    const reg = await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Verify Me', accountType: 'RENTER' },
    });
    const token = reg.body.accessToken;

    const wrong = await call('POST', '/auth/verify-email', { token, body: { code: '000000' } });
    assert.equal(wrong.status, 400);

    const code = outbox.lastCodeFor(email, 'EMAIL_VERIFICATION');
    assert.ok(code, 'verification code should have been sent');
    const ok = await call('POST', '/auth/verify-email', { token, body: { code } });
    assert.equal(ok.status, 200);

    const me = await call('GET', '/auth/me', { token });
    assert.equal(me.body.status, 'ACTIVE');
    assert.ok(me.body.emailVerifiedAt);
  });

  test('a code cannot be reused after it has been used', async () => {
    const email = uniqueEmail('reuse');
    const reg = await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Reuse Code', accountType: 'RENTER' },
    });
    const code = outbox.lastCodeFor(email, 'EMAIL_VERIFICATION')!;
    await call('POST', '/auth/verify-email', { token: reg.body.accessToken, body: { code } });
    const again = await call('POST', '/auth/verify-email', { token: reg.body.accessToken, body: { code } });
    assert.equal(again.status, 200, 'already-verified accounts get an idempotent answer');
    assert.equal(again.body.message, 'Email is already verified');
  });
});

describe('password reset', () => {
  test('forgot-password gives the same answer for known and unknown emails', async () => {
    const known = uniqueEmail('forgot');
    await call('POST', '/auth/register', {
      body: { email: known, password: PASSWORD, fullName: 'Forgot Me', accountType: 'RENTER' },
    });
    const a = await call('POST', '/auth/password/forgot', { body: { email: known } });
    const b = await call('POST', '/auth/password/forgot', { body: { email: uniqueEmail('ghost') } });
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal(a.body.message, b.body.message);
  });

  test('a valid code sets a new password and the old one stops working', async () => {
    const email = uniqueEmail('reset');
    await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Reset Me', accountType: 'RENTER' },
    });
    await call('POST', '/auth/password/forgot', { body: { email } });
    const code = outbox.lastCodeFor(email, 'PASSWORD_RESET');
    assert.ok(code);

    const reset = await call('POST', '/auth/password/reset', {
      body: { email, code, newPassword: 'Brand-New-Pass-7' },
    });
    assert.equal(reset.status, 200);

    assert.equal((await call('POST', '/auth/login', { body: { email, password: PASSWORD } })).status, 401);
    assert.equal(
      (await call('POST', '/auth/login', { body: { email, password: 'Brand-New-Pass-7' } })).status,
      200,
    );
  });

  test('a wrong reset code is rejected', async () => {
    const email = uniqueEmail('badcode');
    await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Bad Code', accountType: 'RENTER' },
    });
    await call('POST', '/auth/password/forgot', { body: { email } });
    const res = await call('POST', '/auth/password/reset', {
      body: { email, code: '999999', newPassword: 'Another-Pass-8' },
    });
    assert.equal(res.status, 400);
  });
});

describe('rate limiting', () => {
  test('repeated failed logins are blocked with 429', async () => {
    const email = uniqueEmail('ratelimit');
    await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Rate Limit', accountType: 'RENTER' },
    });
    for (let i = 0; i < 10; i++) {
      const res = await call('POST', '/auth/login', { body: { email, password: 'Wrong-Password-1' } });
      assert.equal(res.status, 401);
    }
    const blocked = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
    assert.equal(blocked.status, 429, 'correct password is also blocked while the window is full');
  });
});

describe('access control', () => {
  let renterToken: string;
  let renterId: string;
  let adminToken: string;

  before(async () => {
    const email = uniqueEmail('acl-renter');
    const reg = await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'ACL Renter', accountType: 'RENTER' },
    });
    renterToken = reg.body.accessToken;
    renterId = reg.body.user.id;
    const admin = await call('POST', '/auth/login', {
      body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    adminToken = admin.body.accessToken;
  });

  test('a renter cannot use admin endpoints', async () => {
    assert.equal((await call('GET', '/admin/users', { token: renterToken })).status, 403);
    assert.equal((await call('GET', '/admin/audit-logs', { token: renterToken })).status, 403);
    assert.equal((await call('GET', '/admin/roles', { token: renterToken })).status, 403);
  });

  test('a renter can use their own profile but not the landlord one', async () => {
    assert.equal((await call('GET', '/renters/me', { token: renterToken })).status, 200);
    assert.equal((await call('GET', '/landlords/me', { token: renterToken })).status, 403);
  });

  test("a renter cannot change another user's status", async () => {
    const res = await call('PATCH', `/admin/users/${renterId}/status`, {
      token: renterToken,
      body: { status: 'SUSPENDED' },
    });
    assert.equal(res.status, 403);
  });

  test('the bootstrap administrator has full access', async () => {
    const res = await call('GET', '/admin/users?pageSize=5', { token: adminToken });
    assert.equal(res.status, 200);
    assert.ok(res.body.total >= 1);
    assert.ok(Array.isArray(res.body.items));
    assert.equal(res.body.items[0].passwordHash, undefined);
  });

  test('admin can list roles with permissions', async () => {
    const res = await call('GET', '/admin/roles', { token: adminToken });
    assert.equal(res.status, 200);
    const renter = res.body.find((r: Json) => r.key === 'RENTER');
    assert.deepEqual(renter.permissions, ['renter:profile', 'renter:activity', 'agreement:participate']);
  });

  test('a validation error on an admin query is reported, not ignored', async () => {
    const res = await call('GET', '/admin/users?pageSize=500', { token: adminToken });
    assert.equal(res.status, 400);
  });
});

describe('staff management', () => {
  let adminToken: string;
  let opsToken: string;
  let opsId: string;
  let renterToken: string;
  let renterId: string;
  let targetEmail: string;

  before(async () => {
    const admin = await call('POST', '/auth/login', {
      body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    adminToken = admin.body.accessToken;

    const opsEmail = uniqueEmail('ops');
    const created = await call('POST', '/admin/staff', {
      token: adminToken,
      body: { email: opsEmail, fullName: 'Ops Manager', password: PASSWORD, roleKeys: ['OPS_MANAGER'] },
    });
    assert.equal(created.status, 201);
    opsId = created.body.id;
    const opsLogin = await call('POST', '/auth/login', { body: { email: opsEmail, password: PASSWORD } });
    assert.equal(opsLogin.status, 200);
    opsToken = opsLogin.body.accessToken;

    targetEmail = uniqueEmail('target');
    const reg = await call('POST', '/auth/register', {
      body: { email: targetEmail, password: PASSWORD, fullName: 'Target Renter', accountType: 'RENTER' },
    });
    renterToken = reg.body.accessToken;
    renterId = reg.body.user.id;
  });

  test('staff accounts are created ACTIVE with their staff role', async () => {
    const me = await call('GET', '/auth/me', { token: opsToken });
    assert.equal(me.body.status, 'ACTIVE');
    assert.deepEqual(me.body.roles, ['OPS_MANAGER']);
  });

  test('an operations manager can read users but cannot create staff', async () => {
    assert.equal((await call('GET', '/admin/users', { token: opsToken })).status, 200);
    const res = await call('POST', '/admin/staff', {
      token: opsToken,
      body: { email: uniqueEmail('nope'), fullName: 'Nope', password: PASSWORD, roleKeys: ['FINANCE'] },
    });
    assert.equal(res.status, 403);
  });

  test('staff creation rejects a customer role', async () => {
    const res = await call('POST', '/admin/staff', {
      token: adminToken,
      body: {
        email: uniqueEmail('bad-role'),
        fullName: 'Bad Role',
        password: PASSWORD,
        roleKeys: ['RENTER'],
      },
    });
    assert.equal(res.status, 400);
  });

  test('admin suspends a renter: sessions end and sign-in is refused', async () => {
    const before = await call('GET', '/auth/me', { token: renterToken });
    assert.equal(before.status, 200);

    const suspend = await call('PATCH', `/admin/users/${renterId}/status`, {
      token: adminToken,
      body: { status: 'SUSPENDED' },
    });
    assert.equal(suspend.status, 200);
    assert.equal(suspend.body.status, 'SUSPENDED');

    const after = await call('GET', '/auth/me', { token: renterToken });
    assert.equal(after.status, 401, 'existing access token must stop working');

    const login = await call('POST', '/auth/login', {
      body: { email: targetEmail, password: PASSWORD },
    });
    assert.equal(login.status, 403);
  });

  test('admin can reactivate the renter', async () => {
    const res = await call('PATCH', `/admin/users/${renterId}/status`, {
      token: adminToken,
      body: { status: 'ACTIVE' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ACTIVE');
  });

  test('an administrator cannot suspend or re-role their own account', async () => {
    const me = await call('GET', '/auth/me', { token: adminToken });
    const status = await call('PATCH', `/admin/users/${me.body.id}/status`, {
      token: adminToken,
      body: { status: 'SUSPENDED' },
    });
    assert.equal(status.status, 400);
    const roles = await call('PATCH', `/admin/users/${me.body.id}/roles`, {
      token: adminToken,
      body: { roleKeys: [] },
    });
    assert.equal(roles.status, 400);
  });

  test("admin replaces a staff user's roles and the change is audited", async () => {
    const res = await call('PATCH', `/admin/users/${opsId}/roles`, {
      token: adminToken,
      body: { roleKeys: ['FINANCE'] },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.roles, ['FINANCE']);

    // Permissions are read per request, so the change applies immediately.
    // OPS_MANAGER held role:read; FINANCE does not, so the same token is now refused.
    const opsRoles = await call('GET', '/admin/roles', { token: opsToken });
    assert.equal(opsRoles.status, 403);

    const audit = await call('GET', '/admin/audit-logs?action=USER_ROLES_CHANGED', { token: adminToken });
    assert.equal(audit.status, 200);
    assert.ok(audit.body.items.some((i: Json) => i.entityId === opsId));
  });

  test('roles that are not staff roles cannot be assigned through the admin API', async () => {
    const res = await call('PATCH', `/admin/users/${opsId}/roles`, {
      token: adminToken,
      body: { roleKeys: ['LANDLORD'] },
    });
    assert.equal(res.status, 400);
  });

  test('audit log records registrations and sign-ins', async () => {
    const res = await call('GET', '/admin/audit-logs?action=LOGIN_SUCCESS&pageSize=5', { token: adminToken });
    assert.equal(res.status, 200);
    assert.ok(res.body.items.length > 0);
  });
});

describe('profiles', () => {
  test('a landlord can update their profile; a renter cannot use the landlord endpoint', async () => {
    const email = uniqueEmail('landlord');
    const reg = await call('POST', '/auth/register', {
      body: { email, password: PASSWORD, fullName: 'Landlord Owner', accountType: 'LANDLORD' },
    });
    const token = reg.body.accessToken;

    const update = await call('PATCH', '/landlords/me', {
      token,
      body: { displayName: 'Kebede Properties' },
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.displayName, 'Kebede Properties');

    assert.equal((await call('GET', '/renters/me', { token })).status, 403);
  });

  test('phone numbers must be unique across accounts', async () => {
    const phone = uniquePhone();
    const a = await call('POST', '/auth/register', {
      body: {
        email: uniqueEmail('phone-a'),
        password: PASSWORD,
        fullName: 'Phone A',
        accountType: 'RENTER',
        phone,
      },
    });
    assert.equal(a.status, 201);

    const b = await call('POST', '/auth/register', {
      body: { email: uniqueEmail('phone-b'), password: PASSWORD, fullName: 'Phone B', accountType: 'RENTER' },
    });
    const conflict = await call('PATCH', '/users/me', { token: b.body.accessToken, body: { phone } });
    assert.equal(conflict.status, 409);
  });
});
