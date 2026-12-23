import { describe, expect, it } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { InvalidInputError, UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { ChangePasswordService } from '#src/modules/auth/services/password/change-password.service.js';
import { SessionIssuerService } from '#src/modules/auth/services/login/session-issuer.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import {
  InMemoryAccounts,
  InMemoryRefreshTokens,
  PassThroughTransactionRunner,
  PlainPasswords,
  type AuthTestEvents,
} from '#src/modules/auth/testing/auth-test-fakes.js';

function setup() {
  const events: AuthTestEvents = [];
  const accounts = new InMemoryAccounts(events);
  const refreshTokens = new InMemoryRefreshTokens(events);
  const jwt = new JwtService({ secret: 'unit-test-secret' });
  const issuer = new SessionIssuerService(new TokenService(refreshTokens, new ConfigService({}), new FakeClock()), jwt);
  const service = new ChangePasswordService(accounts, refreshTokens, new PlainPasswords(), issuer, new PassThroughTransactionRunner(events));
  return { service, accounts, refreshTokens, jwt, events };
}

const input = { currentPassword: 'Old@1234', newPassword: 'New@5678' };

describe('ChangePasswordService', () => {
  it.each(['CUSTOMER', 'STAFF', 'ADMIN'] as const)(
    'BR-AUTH-03, BR-AUTH-06: a %s changes the password; every old session ends and the caller gets a new pair with the new version',
    async (role) => {
      const { service, accounts, refreshTokens, jwt, events } = setup();
      const account = accounts.add({ role, passwordHash: 'plain:Old@1234', sessionVersion: 3 });
      refreshTokens.add(account.id);
      refreshTokens.add(account.id);

      const result = await service.changePassword({ accountId: account.id, sessionVersion: 3 }, input);

      expect(accounts.rows.get(account.id)).toMatchObject({ passwordHash: 'plain:New@5678', sessionVersion: 4 });
      expect(jwt.verify<{ sub: string; sessionVersion: number }>(result.accessToken)).toMatchObject({ sub: account.id, sessionVersion: 4 });
      // Only the refresh token issued for the caller is still usable.
      expect(refreshTokens.usableOf(account.id)).toHaveLength(1);
      expect(result.rawRefreshToken).toEqual(expect.any(String));
      expect(events).toEqual([
        'begin',
        `lock ${account.id}`,
        `change password ${account.id}`,
        `revoke refresh ${account.id}`,
        `issue refresh ${account.id}`,
        'commit',
      ]);
    },
  );

  it('US-507 AC1: a wrong current password is 400 current_password_incorrect and changes nothing', async () => {
    const { service, accounts, refreshTokens } = setup();
    const account = accounts.add({ passwordHash: 'plain:Old@1234' });
    refreshTokens.add(account.id);

    const error = await service
      .changePassword({ accountId: account.id, sessionVersion: 0 }, { ...input, currentPassword: 'Wrong@1234' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toMatchObject({ code: 'current_password_incorrect' });
    expect(accounts.rows.get(account.id)).toMatchObject({ passwordHash: 'plain:Old@1234', sessionVersion: 0 });
    expect(refreshTokens.usableOf(account.id)).toHaveLength(1);
  });

  it('US-507 AC3: an account without a password (Google only) is 400 password_not_set and changes nothing', async () => {
    const { service, accounts, refreshTokens } = setup();
    const account = accounts.add({ role: 'CUSTOMER', passwordHash: null, googleSubject: 'g-1' });
    refreshTokens.add(account.id);

    const error = await service.changePassword({ accountId: account.id, sessionVersion: 0 }, input).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toMatchObject({ code: 'password_not_set' });
    expect(accounts.rows.get(account.id)).toMatchObject({ passwordHash: null, sessionVersion: 0 });
    expect(refreshTokens.usableOf(account.id)).toHaveLength(1);
  });

  it('BR-AUTH-06: a session whose version changed meanwhile (password reset, logout-all) is 401 and changes nothing', async () => {
    const { service, accounts } = setup();
    const account = accounts.add({ passwordHash: 'plain:Old@1234', sessionVersion: 2 });

    await expect(service.changePassword({ accountId: account.id, sessionVersion: 1 }, input)).rejects.toBeInstanceOf(UnauthenticatedError);
    expect(accounts.rows.get(account.id)).toMatchObject({ passwordHash: 'plain:Old@1234', sessionVersion: 2 });
  });

  it('BR-AUTH-06: a version bumped between the check and the lock is caught under the lock and changes nothing', async () => {
    const { service, accounts } = setup();
    const account = accounts.add({ passwordHash: 'plain:Old@1234', sessionVersion: 0 });
    // logout-all on another device commits after the unlocked read but before this request takes the lock.
    const findById = accounts.findById.bind(accounts);
    accounts.findById = async (id, options) => {
      if (options?.lockForUpdate) accounts.rows.get(id)!.sessionVersion += 1;
      return findById(id, options);
    };

    await expect(service.changePassword({ accountId: account.id, sessionVersion: 0 }, input)).rejects.toBeInstanceOf(UnauthenticatedError);
    expect(accounts.rows.get(account.id)?.passwordHash).toBe('plain:Old@1234');
  });

  it('BR-AUTH-06: a disabled account is 401 and changes nothing', async () => {
    const { service, accounts } = setup();
    const account = accounts.add({ passwordHash: 'plain:Old@1234', status: 'DISABLED' });

    await expect(service.changePassword({ accountId: account.id, sessionVersion: 0 }, input)).rejects.toBeInstanceOf(UnauthenticatedError);
  });
});
