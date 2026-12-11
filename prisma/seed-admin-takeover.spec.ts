import { describe, expect, it } from 'vitest';
import { ensureSingleAdminInTransaction, type AccountType, type AdminSeedTransaction } from './seed-admin.js';

type FakeAccount = { id: string; email: string; role: AccountType; passwordHash: string; sessionVersion: number; activeRefreshTokens: number };

function fakeTransaction(accounts: FakeAccount[]): AdminSeedTransaction {
  let nextId = accounts.length;
  return {
    $queryRaw: async () => [],
    user: {
      // Return copies, like Prisma: later writes must not change rows already read.
      findFirst: async ({ where }) => {
        const admin = accounts.find((account) => account.role === 'ADMIN' && account.email !== where.email.not);
        return admin ? { id: admin.id, email: admin.email } : null;
      },
      findUnique: async ({ where }) => {
        const account = accounts.find((candidate) => candidate.email === where.email);
        return account ? { role: account.role } : null;
      },
      update: async ({ where, data }) => {
        const account = accounts.find((candidate) => candidate.id === where.id)!;
        account.email = data.email;
        account.passwordHash = data.passwordHash;
        account.sessionVersion += data.sessionVersion.increment;
        return { email: account.email };
      },
      create: async ({ data }) => {
        const account = {
          id: String(++nextId),
          email: data.email,
          role: data.role,
          passwordHash: data.passwordHash,
          sessionVersion: 0,
          activeRefreshTokens: 0,
        };
        accounts.push(account);
        return { email: account.email };
      },
    },
    refreshToken: {
      updateMany: async ({ where }) => {
        const account = accounts.find((candidate) => candidate.id === where.userId)!;
        const count = account.activeRefreshTokens;
        account.activeRefreshTokens = 0;
        return { count };
      },
    },
  };
}

function account(overrides: Partial<FakeAccount> & Pick<FakeAccount, 'id' | 'email' | 'role'>): FakeAccount {
  return { passwordHash: 'old-hash', sessionVersion: 0, activeRefreshTokens: 0, ...overrides };
}

const target = 'fixed.admin@example.test';
const input = { email: target, passwordHash: 'new-hash', allowTakeover: true };

describe('admin seed with a fixed bootstrap email', () => {
  it('creates the Admin when none exists', async () => {
    const accounts: FakeAccount[] = [];

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), input);

    expect(result).toEqual({ status: 'ensured', email: target });
    expect(accounts).toMatchObject([{ email: target, role: 'ADMIN', passwordHash: 'new-hash' }]);
  });

  it('keeps the password of an Admin that already has the bootstrap email', async () => {
    const accounts = [account({ id: '1', email: target, role: 'ADMIN', passwordHash: 'changed-by-user', sessionVersion: 3 })];

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), input);

    expect(result).toEqual({ status: 'ensured', email: target });
    expect(accounts).toMatchObject([{ email: target, passwordHash: 'changed-by-user', sessionVersion: 3 }]);
  });

  it('moves another Admin to the bootstrap email and password outside production and ends its sessions', async () => {
    const accounts = [account({ id: '1', email: 'old.admin@example.test', role: 'ADMIN', sessionVersion: 2, activeRefreshTokens: 2 })];

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), input);

    expect(result).toEqual({ status: 'renamed', previousEmail: 'old.admin@example.test', email: target });
    expect(accounts).toEqual([account({ id: '1', email: target, role: 'ADMIN', passwordHash: 'new-hash', sessionVersion: 3 })]);
  });

  it('leaves another Admin untouched when takeover is not allowed', async () => {
    const accounts = [account({ id: '1', email: 'company@example.test', role: 'ADMIN' })];
    const before = structuredClone(accounts);

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), { ...input, allowTakeover: false });

    expect(result).toEqual({ status: 'skipped', existingEmail: 'company@example.test' });
    expect(accounts).toEqual(before);
  });

  it('refuses to move the Admin when another account already holds the bootstrap email', async () => {
    const accounts = [account({ id: '1', email: 'old.admin@example.test', role: 'ADMIN' }), account({ id: '2', email: target, role: 'CUSTOMER' })];
    const before = structuredClone(accounts);

    await expect(ensureSingleAdminInTransaction(fakeTransaction(accounts), input)).rejects.toThrow(/fixed\.admin@example\.test.*CUSTOMER/);
    expect(accounts).toEqual(before);
  });

  it('refuses to turn a non-Admin account holding the bootstrap email into the Admin', async () => {
    const accounts = [account({ id: '1', email: target, role: 'STAFF' })];
    const before = structuredClone(accounts);

    await expect(ensureSingleAdminInTransaction(fakeTransaction(accounts), input)).rejects.toThrow(/fixed\.admin@example\.test.*STAFF/);
    expect(accounts).toEqual(before);
  });
});
