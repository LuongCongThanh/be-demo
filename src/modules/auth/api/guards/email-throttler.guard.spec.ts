import { ExecutionContext, HttpException } from '@nestjs/common';
import { RateLimitStore, RateLimitStoreUnavailableError } from '#src/infrastructure/rate-limit/rate-limit-store.port.js';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';

class FakeRateLimitStore extends RateLimitStore {
  readonly keys = new Set<string>();
  failing = false;

  increment(): never {
    throw new Error('not used by EmailThrottlerGuard');
  }

  acquireOnce(key: string): Promise<boolean> {
    if (this.failing) return Promise.reject(new RateLimitStoreUnavailableError());
    if (this.keys.has(key)) return Promise.resolve(false);
    this.keys.add(key);
    return Promise.resolve(true);
  }
}

function createContext(options: { route?: string; body?: Record<string, unknown> }): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ route: { path: options.route ?? '/auth/forgot-password' }, body: options.body ?? {}, ip: '127.0.0.1' }),
    }),
  } as unknown as ExecutionContext;
}

describe('EmailThrottlerGuard', () => {
  let store: FakeRateLimitStore;
  let guard: EmailThrottlerGuard;

  beforeEach(() => {
    store = new FakeRateLimitStore();
    guard = new EmailThrottlerGuard(store);
  });

  it('TC-RL-101: allows the first request for an email, then 429 for the same route and email', async () => {
    const context = createContext({ body: { email: 'User@Example.com ' } });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(createContext({ body: { email: 'user@example.com' } }))).rejects.toMatchObject({ status: 429 });
  });

  it('TC-RL-101: does not count a different email against the same bucket', async () => {
    await guard.canActivate(createContext({ body: { email: 'first@example.com' } }));

    await expect(guard.canActivate(createContext({ body: { email: 'second@example.com' } }))).resolves.toBe(true);
  });

  it('TC-RL-102: tracks routes independently for the same email', async () => {
    await guard.canActivate(createContext({ route: '/auth/forgot-password', body: { email: 'user@example.com' } }));

    await expect(guard.canActivate(createContext({ route: '/auth/resend-activation', body: { email: 'user@example.com' } }))).resolves.toBe(true);
  });

  it('TC-RL-103: never puts the raw email into the store key', async () => {
    await guard.canActivate(createContext({ body: { email: 'user@example.com' } }));

    const [key] = [...store.keys];
    expect(key).toBeDefined();
    expect(key).not.toContain('user@example.com');
  });

  it('TC-RL-106: fails closed with the store error (503) when the store is down', async () => {
    store.failing = true;

    await expect(guard.canActivate(createContext({ body: { email: 'user@example.com' } }))).rejects.toBeInstanceOf(RateLimitStoreUnavailableError);
  });

  it.each([{}, { email: '' }, { email: '   ' }])('TC-RL-107: lets %j through without counting, so validation answers 400', async (body) => {
    await expect(guard.canActivate(createContext({ body }))).resolves.toBe(true);
    await expect(guard.canActivate(createContext({ body }))).resolves.toBe(true);
    expect(store.keys.size).toBe(0);
  });

  it('throws an HttpException, not a plain error, on 429', async () => {
    await guard.canActivate(createContext({ body: { email: 'a@example.com' } }));

    await expect(guard.canActivate(createContext({ body: { email: 'a@example.com' } }))).rejects.toBeInstanceOf(HttpException);
  });
});
