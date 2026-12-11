import { describe, expect, it } from 'vitest';
import { ensureSingleAdminInTransaction, type AdminSeedTransaction } from './seed-admin.js';

type FakeAccount = { id: string; email: string; role: 'ADMIN' | 'STAFF' | 'CUSTOMER'; passwordHash: string; sessionVersion: number };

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
      upsert: async ({ where, update, create }) => {
        const existing = accounts.find((account) => account.email === where.email);
        if (existing) {
          existing.role = update.role;
          return existing;
        }
        const account = { id: String(++nextId), email: create.email, role: create.role, passwordHash: create.passwordHash, sessionVersion: 0 };
        accounts.push(account);
        return account;
      },
    },
  };
}

const target = 'fixed.admin@example.test';

describe('admin seed with a fixed bootstrap email', () => {
  it('creates the Admin when none exists', async () => {
    const accounts: FakeAccount[] = [];

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), { email: target, passwordHash: 'new-hash', allowTakeover: true });

    expect(result).toEqual({ status: 'ensured', email: target });
    expect(accounts).toMatchObject([{ email: target, role: 'ADMIN', passwordHash: 'new-hash' }]);
  });

  it('keeps the password of an Admin that already has the bootstrap email', async () => {
    const accounts: FakeAccount[] = [{ id: '1', email: target, role: 'ADMIN', passwordHash: 'changed-by-user', sessionVersion: 3 }];

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), { email: target, passwordHash: 'new-hash', allowTakeover: true });

    expect(result).toEqual({ status: 'ensured', email: target });
    expect(accounts).toMatchObject([{ email: target, passwordHash: 'changed-by-user', sessionVersion: 3 }]);
  });

  it('moves another Admin to the bootstrap email and password outside production', async () => {
    const accounts: FakeAccount[] = [{ id: '1', email: 'old.admin@example.test', role: 'ADMIN', passwordHash: 'old-hash', sessionVersion: 2 }];

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), { email: target, passwordHash: 'new-hash', allowTakeover: true });

    expect(result).toEqual({ status: 'renamed', previousEmail: 'old.admin@example.test', email: target });
    // Old sessions end, like a password change through PUT /me/password.
    expect(accounts).toEqual([{ id: '1', email: target, role: 'ADMIN', passwordHash: 'new-hash', sessionVersion: 3 }]);
  });

  it('leaves another Admin untouched when takeover is not allowed', async () => {
    const accounts: FakeAccount[] = [{ id: '1', email: 'company@example.test', role: 'ADMIN', passwordHash: 'old-hash', sessionVersion: 0 }];

    const result = await ensureSingleAdminInTransaction(fakeTransaction(accounts), { email: target, passwordHash: 'new-hash', allowTakeover: false });

    expect(result).toEqual({ status: 'skipped', existingEmail: 'company@example.test' });
    expect(accounts).toEqual([{ id: '1', email: 'company@example.test', role: 'ADMIN', passwordHash: 'old-hash', sessionVersion: 0 }]);
  });

  it('refuses to move the Admin when another account already holds the bootstrap email', async () => {
    const accounts: FakeAccount[] = [
      { id: '1', email: 'old.admin@example.test', role: 'ADMIN', passwordHash: 'old-hash', sessionVersion: 0 },
      { id: '2', email: target, role: 'CUSTOMER', passwordHash: 'customer-hash', sessionVersion: 0 },
    ];
    const before = structuredClone(accounts);

    await expect(
      ensureSingleAdminInTransaction(fakeTransaction(accounts), { email: target, passwordHash: 'new-hash', allowTakeover: true }),
    ).rejects.toThrow(/fixed\.admin@example\.test.*CUSTOMER/);
    expect(accounts).toEqual(before);
  });
});
