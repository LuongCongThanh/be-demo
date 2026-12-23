import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { JwtService } from '@nestjs/jwt';
import { SessionService } from '#src/modules/auth/services/login/session.service.js';
import { SessionIssuerService } from '#src/modules/auth/services/login/session-issuer.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';

function createHarness(clock = new FakeClock()) {
  const accounts = {
    findByEmail: vi.fn().mockResolvedValue(null),
    // Tài khoản đọc sau khi khoá dòng `users` trong giao dịch refresh.
    findById: vi.fn().mockResolvedValue({ id: 'user-1', email: 'user@example.com', sessionVersion: 0, role: 'CUSTOMER', status: 'ACTIVE' }),
    bumpSessionVersion: vi.fn().mockResolvedValue(undefined),
  };
  const transactionRunner = { run: vi.fn(<T>(work: () => Promise<T>) => work()) };

  const tokens = {
    findRefreshSession: vi.fn().mockResolvedValue(null),
    // 'claimed' by default; 'rotated' simulates losing the race to a concurrent /auth/refresh call,
    // 'revoked' a token revoked meanwhile by logout-all, a password change or disabling.
    claimRefreshToken: vi.fn().mockResolvedValue('claimed'),
    revokeRefreshToken: vi.fn().mockResolvedValue(undefined),
    revokeRefreshTokensOf: vi.fn().mockResolvedValue(undefined),
  };

  const passwordService = {
    verify: vi.fn().mockResolvedValue(true),
  };

  const tokenService = {
    hashRawToken: vi.fn((rawCode: string) => `hash-of-${rawCode}`),
    createRefreshToken: vi.fn().mockResolvedValue('raw-refresh-token-abc'),
  };

  const jwtService = {
    sign: vi.fn().mockReturnValue('signed-access-token'),
  };

  const issuer = new SessionIssuerService(tokenService as unknown as TokenService, jwtService as unknown as JwtService);
  const service = new SessionService(
    accounts as never,
    tokens as never,
    passwordService as unknown as PasswordService,
    tokenService as unknown as TokenService,
    issuer,
    transactionRunner as never,
    clock,
  );

  return { service, accounts, tokens, passwordService, tokenService, jwtService, transactionRunner };
}

describe('SessionService.login', () => {
  // Shared valid user shape — tests override only the field that actually
  // matters for that case, keeping it visible at a glance (same pattern as
  // validRegisterDto()/validRecord() above).
  function validLoginUser(overrides: Record<string, unknown> = {}) {
    return {
      id: 'user-1',
      email: 'user@example.com',
      fullName: 'Nguyen Van A',
      passwordHash: 'hashed',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      sessionVersion: 0,
      role: 'CUSTOMER',
      ...overrides,
    };
  }

  it('throws UnauthenticatedError when the email does not exist', async () => {
    const { service, accounts, passwordService } = createHarness();
    accounts.findByEmail.mockResolvedValue(null);

    await expect(service.login({ email: 'nobody@example.com', password: 'Abcde@123456789' }, 'storefront')).rejects.toThrow(UnauthenticatedError);
    expect(passwordService.verify).not.toHaveBeenCalled();
  });

  it('throws the exact same error as "email does not exist" when the password is wrong', async () => {
    // Same error/message on purpose — this is what hides which case
    // happened (enumeration hiding), see 05-login.md.
    const { service, accounts, passwordService } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser());
    passwordService.verify.mockResolvedValue(false);

    await expect(service.login({ email: 'user@example.com', password: 'wrong' }, 'storefront')).rejects.toThrow(
      new UnauthenticatedError('Invalid email or password'),
    );
  });

  it('still logs in with the right password after 6 consecutive wrong ones (no account lockout, BR-AUTH-07)', async () => {
    // The harness port only reads accounts: a wrong password must not write
    // any lock state. Brute force is throttled per IP instead (05-auth-security.md §7).
    const { service, accounts, passwordService } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser());
    passwordService.verify.mockResolvedValue(false);

    for (let attempt = 0; attempt < 6; attempt++) {
      await expect(service.login({ email: 'user@example.com', password: 'wrong' }, 'storefront')).rejects.toThrow(
        new UnauthenticatedError('Invalid email or password'),
      );
    }

    passwordService.verify.mockResolvedValue(true);
    const result = await service.login({ email: 'user@example.com', password: 'Abcde@123456789' }, 'storefront');

    expect(result.accessToken).toBe('signed-access-token');
  });

  it.each(['STAFF', 'ADMIN'] as const)('allows %s login through the shared credential flow', async (role) => {
    const { service, accounts, passwordService } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser({ role }));

    const result = await service.login({ email: `${role.toLowerCase()}@example.com`, password: 'Abcde@123456789' }, 'backoffice');

    expect(passwordService.verify).toHaveBeenCalled();
    expect(result.user.role).toBe(role);
  });

  it('throws the generic credentials error, checked only after the password is confirmed correct, when the account is DISABLED', async () => {
    const { service, accounts, passwordService } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser({ status: 'DISABLED' }));

    await expect(service.login({ email: 'user@example.com', password: 'Abcde@123456789' }, 'storefront')).rejects.toThrow(
      new UnauthenticatedError('Invalid email or password'),
    );
    expect(passwordService.verify).toHaveBeenCalled();
  });

  it('rejects a PENDING account without a password with the generic error and never verifies a null hash', async () => {
    const { service, accounts, passwordService, jwtService } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser({ status: 'PENDING', passwordHash: null }));

    await expect(service.login({ email: 'user@example.com', password: 'Abcde@123456789' }, 'storefront')).rejects.toThrow(
      new UnauthenticatedError('Invalid email or password'),
    );
    expect(passwordService.verify).not.toHaveBeenCalled();
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it.each([
    ['CUSTOMER', 'backoffice'],
    ['STAFF', 'storefront'],
    ['ADMIN', 'storefront'],
  ] as const)(
    'rejects %s on the %s surface with the wrong-password error, after the password check, without a session (BR-AUTH-08)',
    async (role, surface) => {
      const { service, accounts, passwordService, tokenService, jwtService } = createHarness();
      accounts.findByEmail.mockResolvedValue(validLoginUser({ role }));

      await expect(service.login({ email: 'user@example.com', password: 'Abcde@123456789' }, surface)).rejects.toThrow(
        new UnauthenticatedError('Invalid email or password'),
      );
      expect(passwordService.verify).toHaveBeenCalled();
      expect(tokenService.createRefreshToken).not.toHaveBeenCalled();
      expect(jwtService.sign).not.toHaveBeenCalled();
    },
  );

  it('rejects a wrong-surface account with the generic error even when its email is not verified', async () => {
    const { service, accounts } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser({ role: 'STAFF', emailVerifiedAt: null }));

    await expect(service.login({ email: 'user@example.com', password: 'Abcde@123456789' }, 'storefront')).rejects.toThrow(
      new UnauthenticatedError('Invalid email or password'),
    );
  });

  it('throws when the account is ACTIVE but the email is not yet verified', async () => {
    const { service, accounts } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser({ emailVerifiedAt: null }));

    await expect(service.login({ email: 'user@example.com', password: 'Abcde@123456789' }, 'storefront')).rejects.toThrow(
      new UnauthenticatedError('Email is not verified'),
    );
  });

  it('returns an access token, a raw refresh token, and the user (without passwordHash) on success', async () => {
    const { service, accounts, tokenService, jwtService } = createHarness();
    accounts.findByEmail.mockResolvedValue(validLoginUser());
    tokenService.createRefreshToken.mockResolvedValue('raw-refresh-token-xyz');
    jwtService.sign.mockReturnValue('signed-access-token-xyz');

    const result = await service.login({ email: 'user@example.com', password: 'Abcde@123456789' }, 'storefront');

    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'user-1',
      email: 'user@example.com',
      role: 'CUSTOMER',
      sessionVersion: 0,
    });
    expect(tokenService.createRefreshToken).toHaveBeenCalledWith('user-1');
    // toEqual pins the exact shape below, so it also proves passwordHash is
    // absent — no separate not.toHaveProperty() assertion needed.
    expect(result).toEqual({
      accessToken: 'signed-access-token-xyz',
      rawRefreshToken: 'raw-refresh-token-xyz',
      user: {
        id: 'user-1',
        email: 'user@example.com',
        fullName: 'Nguyen Van A',
        role: 'CUSTOMER',
        emailVerified: true,
      },
    });
  });
});

describe('SessionService.refreshToken', () => {
  // Shared valid record shape — tests override only the field that actually
  // matters for that case (same pattern as validLoginUser() above).
  function validRefreshTokenRecord(overrides: Record<string, unknown> = {}) {
    return {
      id: 'token-1',
      userId: 'user-1',
      revokedAt: null,
      rotatedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'user@example.com', sessionVersion: 0, role: 'CUSTOMER' },
      ...overrides,
    };
  }

  it('throws UnauthenticatedError when no raw token is given', async () => {
    const { service } = createHarness();

    await expect(service.refreshToken(undefined)).rejects.toThrow(new UnauthenticatedError('Missing refresh token'));
  });

  it('throws UnauthenticatedError when the token hash matches no record', async () => {
    const { service, tokens, tokenService } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(null);
    tokenService.hashRawToken.mockReturnValue('hash-of-unknown-token');

    await expect(service.refreshToken('unknown-token')).rejects.toThrow(new UnauthenticatedError('Invalid refresh token'));
    expect(tokens.findRefreshSession).toHaveBeenCalledWith('hash-of-unknown-token');
  });

  it('BR-AUTH-05: detects reuse of an already-rotated token: rejects and revokes every other session of that user', async () => {
    // rotatedAt != null means this exact token already went through rotation once — someone else presenting it
    // again means it leaked.
    const { service, tokens } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord({ revokedAt: new Date(), rotatedAt: new Date() }));

    await expect(service.refreshToken('reused-token')).rejects.toThrow(
      new UnauthenticatedError('Refresh token has been revoked — all login sessions have been logged out for security reasons'),
    );
    expect(tokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['user-1']);
  });

  it('BR-AUTH-06: rejects a token revoked by logout-all or a password change without revoking the sessions issued after it', async () => {
    // Another device refreshing with its old token after a password change must not log out the browser that
    // changed the password.
    const { service, tokens } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord({ revokedAt: new Date() }));

    await expect(service.refreshToken('revoked-token')).rejects.toThrow(new UnauthenticatedError('Invalid refresh token'));
    expect(tokens.revokeRefreshTokensOf).not.toHaveBeenCalled();
    expect(tokens.claimRefreshToken).not.toHaveBeenCalled();
  });

  it('BR-AUTH-06: a token revoked between the read and the claim is rejected without revoking the other sessions', async () => {
    const { service, tokens } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord());
    tokens.claimRefreshToken.mockResolvedValue('revoked');

    await expect(service.refreshToken('valid-token')).rejects.toThrow(new UnauthenticatedError('Invalid refresh token'));
    expect(tokens.revokeRefreshTokensOf).not.toHaveBeenCalled();
  });

  it.each([
    ['1 ms before its 7 days run out is rotated', -1, true],
    ['1 ms after its 7 days ran out is expired', 1, false],
  ])('BR-AUTH-05: a session last used 7 days ago %s, by the clock [TC-CLOCK-012]', async (_label, offsetMs, rotates) => {
    const expiresAt = new Date('2026-12-30T08:00:00.000Z');
    const { service, tokens } = createHarness(new FakeClock(new Date(expiresAt.getTime() + offsetMs)));
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord({ expiresAt }));

    const result = service.refreshToken('valid-token');

    if (rotates) {
      await expect(result).resolves.toEqual({ accessToken: 'signed-access-token', newRawRefreshToken: 'raw-refresh-token-abc' });
      expect(tokens.claimRefreshToken).toHaveBeenCalledWith('token-1');
    } else {
      await expect(result).rejects.toThrow(new UnauthenticatedError('Refresh token has expired'));
      expect(tokens.claimRefreshToken).not.toHaveBeenCalled();
    }
  });

  it('throws UnauthenticatedError when the token has expired', async () => {
    const { service, tokens } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord({ expiresAt: new Date(Date.now() - 1000) }));

    await expect(service.refreshToken('expired-token')).rejects.toThrow(new UnauthenticatedError('Refresh token has expired'));
  });

  it('BR-AUTH-05: treats losing the rotation-claim race as reuse: rejects and revokes every other session too', async () => {
    // Simulates 2 concurrent /auth/refresh calls with the same valid token:
    // both pass the revokedAt/expiresAt checks above before either commits,
    // but the conditional updateMany's WHERE re-checks revokedAt: null at
    // write time, so only one of them actually claims it — this one loses
    // (matches zero rows).
    const { service, tokens } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord());
    tokens.claimRefreshToken.mockResolvedValue('rotated');

    await expect(service.refreshToken('valid-token')).rejects.toThrow(
      new UnauthenticatedError('Refresh token has been revoked — all login sessions have been logged out for security reasons'),
    );
    expect(tokens.claimRefreshToken).toHaveBeenCalledWith('token-1');
    // Losing the claim must still cascade to revoking every other session —
    // same consequence as genuine reuse detection above.
    expect(tokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['user-1']);
  });

  it.each(['PENDING', 'DISABLED'])('rejects a %s account without rotating or issuing anything', async (status) => {
    const { service, tokens, accounts, tokenService, jwtService } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord());
    accounts.findById.mockResolvedValue({ id: 'user-1', email: 'user@example.com', sessionVersion: 0, role: 'CUSTOMER', status });

    await expect(service.refreshToken('valid-token')).rejects.toThrow(new UnauthenticatedError('Invalid refresh token'));
    expect(tokens.claimRefreshToken).not.toHaveBeenCalled();
    expect(tokenService.createRefreshToken).not.toHaveBeenCalled();
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('rotates: revokes the presented token and returns a new access token + new raw refresh token', async () => {
    const { service, tokens, accounts, tokenService, jwtService, transactionRunner } = createHarness();
    tokens.findRefreshSession.mockResolvedValue(validRefreshTokenRecord());
    // The access token carries the version read AFTER the account row lock, not the one joined to the token record.
    accounts.findById.mockResolvedValue({ id: 'user-1', email: 'user@example.com', sessionVersion: 4, role: 'CUSTOMER', status: 'ACTIVE' });
    tokenService.createRefreshToken.mockResolvedValue('new-raw-refresh-token');
    jwtService.sign.mockReturnValue('new-signed-access-token');

    const result = await service.refreshToken('valid-token');

    expect(transactionRunner.run).toHaveBeenCalledTimes(1);
    expect(accounts.findById).toHaveBeenCalledWith('user-1', { lockForUpdate: true });
    expect(tokens.claimRefreshToken).toHaveBeenCalledWith('token-1');
    expect(tokenService.createRefreshToken).toHaveBeenCalledWith('user-1');
    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'user-1',
      email: 'user@example.com',
      role: 'CUSTOMER',
      sessionVersion: 4,
    });
    expect(result).toEqual({
      accessToken: 'new-signed-access-token',
      newRawRefreshToken: 'new-raw-refresh-token',
    });
  });
});

describe('SessionService.logout', () => {
  it('revokes the refresh token matching the given raw token, hashed and only if not already revoked', async () => {
    const { service, tokens, tokenService } = createHarness();
    tokenService.hashRawToken.mockReturnValue('hash-of-raw-refresh-token');

    await service.logout('raw-refresh-token');

    expect(tokenService.hashRawToken).toHaveBeenCalledWith('raw-refresh-token');
    expect(tokens.revokeRefreshToken).toHaveBeenCalledWith('hash-of-raw-refresh-token');
  });

  it('does not throw when the token hash matches no record', async () => {
    const { service } = createHarness();
    await expect(service.logout('unknown-token')).resolves.toBeUndefined();
  });
});

describe('SessionService.logoutAll', () => {
  it('BR-AUTH-06: under the account lock, bumps the session version and revokes every refresh token in one transaction', async () => {
    const { service, tokens, accounts, transactionRunner } = createHarness();
    const order: string[] = [];
    accounts.findById.mockImplementation(() => (order.push('lock'), Promise.resolve({ id: 'user-1', status: 'ACTIVE' })));
    accounts.bumpSessionVersion.mockImplementation(() => (order.push('bump'), Promise.resolve()));
    tokens.revokeRefreshTokensOf.mockImplementation(() => (order.push('revoke'), Promise.resolve()));
    transactionRunner.run.mockImplementation(async <T>(work: () => Promise<T>) => {
      order.push('begin');
      const result = await work();
      order.push('commit');
      return result;
    });

    await service.logoutAll('user-1');

    expect(accounts.findById).toHaveBeenCalledWith('user-1', { lockForUpdate: true });
    expect(accounts.bumpSessionVersion).toHaveBeenCalledWith('user-1');
    expect(tokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['user-1']);
    expect(order).toEqual(['begin', 'lock', 'bump', 'revoke', 'commit']);
  });
});
