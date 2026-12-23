import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';

function createConfigMock() {
  return { get: vi.fn((_key: string, defaultValue?: unknown) => defaultValue) };
}

// Repository giả cài đặt port `AuthTokenRepository`.
function createHarness(config: unknown = createConfigMock()) {
  const tokens = { createRefreshToken: vi.fn().mockResolvedValue(undefined) };
  const service = new TokenService(tokens as never, config as never, new FakeClock(new Date('2026-12-23T08:00:00.000Z')));
  return { service, tokens };
}

describe('TokenService.generateOpaqueToken', () => {
  it('returns a 32-byte hex raw token with its SHA-256 hash, different on every call', () => {
    const { service } = createHarness();
    const first = service.generateOpaqueToken();
    const second = service.generateOpaqueToken();

    expect(first.rawToken).toMatch(/^[0-9a-f]{64}$/);
    expect(first.tokenHash).toBe(service.hashRawToken(first.rawToken));
    expect(first.tokenHash).not.toBe(first.rawToken);
    expect(second.rawToken).not.toBe(first.rawToken);
  });
});

describe('TokenService.createRefreshToken', () => {
  it('creates a refresh token record with a hash, not the raw token', async () => {
    const { service, tokens } = createHarness();

    const rawToken = await service.createRefreshToken('user-1');

    expect(rawToken).toMatch(/^[0-9a-f]{64}$/); // 32-byte opaque token, hex-encoded
    const [userId, tokenHash, expiresAt] = tokens.createRefreshToken.mock.calls[0];
    expect(userId).toBe('user-1');
    expect(tokenHash).not.toBe(rawToken);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/); // sha256 hex
    expect(expiresAt).toBeInstanceOf(Date);
  });

  it('returns a different raw token on every call', async () => {
    const { service } = createHarness();

    const first = await service.createRefreshToken('user-1');
    const second = await service.createRefreshToken('user-1');

    expect(first).not.toBe(second);
  });

  it('BR-AUTH-05: by default a refresh token lasts 7 days from the clock time, whatever the account type [TC-CLOCK-012]', async () => {
    const { service, tokens } = createHarness();

    await service.createRefreshToken('user-1');

    expect(tokens.createRefreshToken).toHaveBeenCalledWith('user-1', expect.any(String), new Date('2026-12-30T08:00:00.000Z'));
  });

  it('sets expiresAt using REFRESH_TOKEN_TTL from config, not a hardcoded value', async () => {
    const config = { get: vi.fn().mockReturnValue('1h') };
    const { service, tokens } = createHarness(config);

    await service.createRefreshToken('user-1');

    expect(config.get).toHaveBeenCalledWith('REFRESH_TOKEN_TTL', '7d');
    const expiresAt = tokens.createRefreshToken.mock.calls[0][2] as Date;
    expect(expiresAt.toISOString()).toBe('2026-12-23T09:00:00.000Z');
  });
});
