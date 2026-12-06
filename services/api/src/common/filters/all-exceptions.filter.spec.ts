import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  ArgumentsHost,
  BadRequestException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function buildHost(url = '/api/v1/things') {
  const json = mock.fn((_body: unknown) => undefined);
  const status = mock.fn((_code: number) => ({ json }));
  const response = { status };
  const request = { method: 'GET', url, id: 'req-123' };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

const logSpy = mock.method(Logger.prototype, 'error', () => undefined);
afterEach(() => logSpy.mock.resetCalls());

test('formats an HttpException using the stable error envelope', () => {
  const { host, status, json } = buildHost('/api/v1/missing');
  new AllExceptionsFilter().catch(new NotFoundException('Property not found'), host);

  assert.equal(status.mock.calls[0].arguments[0], 404);
  const body = json.mock.calls[0].arguments[0] as Record<string, unknown>;
  assert.equal(body.statusCode, 404);
  assert.equal(body.error, 'Not Found');
  assert.equal(body.message, 'Property not found');
  assert.equal(body.path, '/api/v1/missing');
  assert.equal(body.requestId, 'req-123');
  assert.equal(typeof body.timestamp, 'string');
});

test('keeps validation messages as an array', () => {
  const { host, json } = buildHost();
  new AllExceptionsFilter().catch(
    new BadRequestException(['email must be an email', 'password is too short']),
    host,
  );
  const body = json.mock.calls[0].arguments[0] as { message: unknown };
  assert.deepEqual(body.message, ['email must be an email', 'password is too short']);
});

test('hides internal error details for unexpected exceptions', () => {
  const { host, status, json } = buildHost();
  new AllExceptionsFilter().catch(new Error('database password leaked here'), host);

  assert.equal(status.mock.calls[0].arguments[0], 500);
  const body = json.mock.calls[0].arguments[0] as Record<string, unknown>;
  assert.equal(body.message, 'Internal server error');
  assert.ok(!JSON.stringify(body).includes('leaked'));
});

test('logs server errors but not client errors', () => {
  new AllExceptionsFilter().catch(new InternalServerErrorException(), buildHost().host);
  assert.equal(logSpy.mock.callCount(), 1);

  logSpy.mock.resetCalls();
  new AllExceptionsFilter().catch(new NotFoundException(), buildHost().host);
  assert.equal(logSpy.mock.callCount(), 0);
});
