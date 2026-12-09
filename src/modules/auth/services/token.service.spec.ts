import { TokenService } from '#src/modules/auth/services/token.service.js';

function createConfigMock() {
  return { get: vi.fn((_key: string, defaultValue?: unknown) => defaultValue) };
}

// Repository giả cài đặt port `AuthTokenRepository`.
function createHarness(config: unknown = createConfigMock()) {
  const tokens = { createRefreshToken: vi.fn().mockResolvedValue(undefined) };
  const service = new TokenService(tokens as never, config as never);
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

  it('sets expiresAt using REFRESH_TOKEN_TTL from config, not a hardcoded value', async () => {
    const config = { get: vi.fn().mockReturnValue('1h') };
    const { service, tokens } = createHarness(config);

    const before = Date.now();
    await service.createRefreshToken('user-1');
    const after = Date.now();

    expect(config.get).toHaveBeenCalledWith('REFRESH_TOKEN_TTL', '7d');
    const expiresAt = tokens.createRefreshToken.mock.calls[0][2] as Date;
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + 60 * 60 * 1000);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(after + 60 * 60 * 1000);
  });
});
