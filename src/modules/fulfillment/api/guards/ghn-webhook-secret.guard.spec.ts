import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { GHN_WEBHOOK_SECRET_HEADER, GhnWebhookSecretGuard } from '#src/modules/fulfillment/api/guards/ghn-webhook-secret.guard.js';

const SECRET = 'test-ghn-webhook-secret-0123456789';

function guardWith(secret: string | undefined) {
  const config = { get: (key: string) => (key === 'GHN_WEBHOOK_SECRET' ? secret : undefined) } as unknown as ConfigService;
  return new GhnWebhookSecretGuard(config);
}

function contextWith(headers: Record<string, string | string[]>): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => ({ headers }) }) } as unknown as ExecutionContext;
}

describe('GhnWebhookSecretGuard', () => {
  it('BR-SHP-06: accepts the callback whose header equals GHN_WEBHOOK_SECRET', () => {
    expect(guardWith(SECRET).canActivate(contextWith({ [GHN_WEBHOOK_SECRET_HEADER]: SECRET }))).toBe(true);
  });

  it.each([
    ['a wrong secret of the same length', { [GHN_WEBHOOK_SECRET_HEADER]: SECRET.replace(/.$/, 'x') }],
    ['a secret of another length', { [GHN_WEBHOOK_SECRET_HEADER]: 'short' }],
    ['an empty header', { [GHN_WEBHOOK_SECRET_HEADER]: '' }],
    ['a repeated header', { [GHN_WEBHOOK_SECRET_HEADER]: [SECRET, SECRET] }],
    ['no header', {}],
  ])('BR-SHP-06: rejects %s with 401 instead of throwing a comparison error', (_case, headers) => {
    expect(() => guardWith(SECRET).canActivate(contextWith(headers))).toThrow(UnauthorizedException);
  });

  it('BR-SHP-06: rejects every callback when GHN_WEBHOOK_SECRET is not configured (fail closed)', () => {
    expect(() => guardWith(undefined).canActivate(contextWith({ [GHN_WEBHOOK_SECRET_HEADER]: '' }))).toThrow(UnauthorizedException);
    expect(() => guardWith('  ').canActivate(contextWith({ [GHN_WEBHOOK_SECRET_HEADER]: '  ' }))).toThrow(UnauthorizedException);
  });
});
