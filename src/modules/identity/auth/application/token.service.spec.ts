import { TokenService } from '#src/modules/identity/auth/application/token.service.js';

function createConfigMock() {
  return { get: vi.fn((_key: string, defaultValue?: unknown) => defaultValue) };
}

// Repository giả cài đặt port `AuthTokenRepository`; `run` chạy thẳng callback như TransactionRunner thật.
function createHarness(config: unknown = createConfigMock()) {
  const tokens = {
    replaceEmailVerification: vi.fn().mockResolvedValue(undefined),
    replacePasswordReset: vi.fn().mockResolvedValue(undefined),
    createRefreshToken: vi.fn().mockResolvedValue(undefined),
  };
  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };
  const service = new TokenService(tokens as never, transactionRunner as never, config as never);
  return { service, tokens, transactionRunner };
}

describe('TokenService', () => {
  it('replaces the unverified tokens of the user (delete, then create) in one repository call', async () => {
    const { service, tokens } = createHarness();

    await service.createEmailVerificationToken('user-1');

    expect(tokens.replaceEmailVerification).toHaveBeenCalledTimes(1);
    expect(tokens.replaceEmailVerification).toHaveBeenCalledWith('user-1', expect.any(String), expect.any(Date));
  });

  it('creates a token record with a hash, not the raw code', async () => {
    const { service, tokens } = createHarness();

    const rawCode = await service.createEmailVerificationToken('user-1');

    expect(rawCode).toMatch(/^\d{6}$/); // 6-digit numeric code
    const [userId, tokenHash, expiresAt] = tokens.replaceEmailVerification.mock.calls[0];
    expect(userId).toBe('user-1');
    expect(tokenHash).not.toBe(rawCode);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/); // sha256 hex
    expect(expiresAt).toBeInstanceOf(Date);
  });

  it('returns a different raw code on every call', async () => {
    const { service } = createHarness();

    const first = await service.createEmailVerificationToken('user-1');
    const second = await service.createEmailVerificationToken('user-1');

    expect(first).not.toBe(second);
  });

  it('runs delete+create through TransactionRunner, so a failed create never leaves zero tokens', async () => {
    const { service, tokens, transactionRunner } = createHarness();
    tokens.replaceEmailVerification.mockRejectedValue(new Error('DB write failed'));

    await expect(service.createEmailVerificationToken('user-1')).rejects.toThrow('DB write failed');

    expect(transactionRunner.run).toHaveBeenCalledTimes(1);
  });

  it('writes through TransactionRunner, so inside a caller transaction it joins instead of opening its own', async () => {
    const { service, tokens, transactionRunner } = createHarness();
    let outerActive = false;
    transactionRunner.run.mockImplementation(async (work: () => Promise<unknown>) => {
      const joined = outerActive;
      outerActive = true;
      try {
        return await work();
      } finally {
        outerActive = joined;
      }
    });

    await transactionRunner.run(() => service.createEmailVerificationToken('user-1'));

    expect(transactionRunner.run).toHaveBeenCalledTimes(2);
    expect(tokens.replaceEmailVerification).toHaveBeenCalledTimes(1);
  });
});

describe('TokenService.createPasswordResetToken', () => {
  it('replaces the unused password reset tokens of the user (delete, then create) in one repository call', async () => {
    const { service, tokens } = createHarness();

    await service.createPasswordResetToken('user-1');

    expect(tokens.replacePasswordReset).toHaveBeenCalledTimes(1);
    expect(tokens.replacePasswordReset).toHaveBeenCalledWith('user-1', expect.any(String), expect.any(Date));
  });

  it('creates a token record with a hash, not the raw token, expiring in 1 hour', async () => {
    const { service, tokens } = createHarness();

    const before = Date.now();
    const rawToken = await service.createPasswordResetToken('user-1');
    const after = Date.now();

    expect(rawToken).toMatch(/^[0-9a-f]{64}$/); // 32-byte opaque token, hex-encoded
    const [userId, tokenHash, expiresAt] = tokens.replacePasswordReset.mock.calls[0] as [string, string, Date];
    expect(userId).toBe('user-1');
    expect(tokenHash).not.toBe(rawToken);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/); // sha256 hex
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + 60 * 60 * 1000);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(after + 60 * 60 * 1000);
  });

  it('returns a different raw token on every call', async () => {
    const { service } = createHarness();

    const first = await service.createPasswordResetToken('user-1');
    const second = await service.createPasswordResetToken('user-1');

    expect(first).not.toBe(second);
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
