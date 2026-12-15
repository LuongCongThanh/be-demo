import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Throttle, ThrottlerException } from '@nestjs/throttler';
import { RateLimitGuard } from '#src/infrastructure/rate-limit/rate-limit.guard.js';
import { RateLimitRecord, RateLimitStore, RateLimitStoreUnavailableError } from '#src/infrastructure/rate-limit/rate-limit-store.port.js';

class FakeRateLimitStore extends RateLimitStore {
  failing = false;
  private readonly hits = new Map<string, number>();

  increment(key: string, ttl: number, limit: number): Promise<RateLimitRecord> {
    if (this.failing) return Promise.reject(new RateLimitStoreUnavailableError());
    const totalHits = (this.hits.get(key) ?? 0) + 1;
    this.hits.set(key, totalHits);
    const isBlocked = totalHits > limit;
    return Promise.resolve({ totalHits, timeToExpire: ttl / 1000, isBlocked, timeToBlockExpire: isBlocked ? ttl / 1000 : 0 });
  }

  acquireOnce(): never {
    throw new Error('not used by RateLimitGuard');
  }
}

class SampleController {
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  ownLimit() {}

  defaultLimit() {}
}

function contextFor(handler: keyof SampleController): ExecutionContext {
  return {
    getClass: () => SampleController,
    getHandler: () => SampleController.prototype[handler],
    switchToHttp: () => ({ getRequest: () => ({ ip: '10.0.0.1', headers: {} }), getResponse: () => ({ header: () => undefined }) }),
  } as unknown as ExecutionContext;
}

describe('RateLimitGuard', () => {
  let store: FakeRateLimitStore;
  let guard: RateLimitGuard;

  beforeEach(async () => {
    store = new FakeRateLimitStore();
    guard = new RateLimitGuard([{ name: 'default', ttl: 60_000, limit: 20 }], store, new Reflector());
    await guard.onModuleInit();
  });

  it('TC-RL-104: store down on a route with its own @Throttle → store error (503)', async () => {
    store.failing = true;

    await expect(guard.canActivate(contextFor('ownLimit'))).rejects.toBeInstanceOf(RateLimitStoreUnavailableError);
  });

  it('TC-RL-105: store down on a route with only the default limit → request passes', async () => {
    store.failing = true;

    await expect(guard.canActivate(contextFor('defaultLimit'))).resolves.toBe(true);
  });

  it('store up: a route over its own limit gets 429', async () => {
    await guard.canActivate(contextFor('ownLimit'));

    await expect(guard.canActivate(contextFor('ownLimit'))).rejects.toBeInstanceOf(ThrottlerException);
  });
});
