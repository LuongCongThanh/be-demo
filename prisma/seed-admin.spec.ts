import { describe, expect, it } from 'vitest';
import { ensureSingleAdmin, type AdminSeedDatabase } from './seed-admin.js';

describe('admin seed concurrency', () => {
  it('creates only one Admin when different bootstrap emails race', async () => {
    const admins: Array<{ id: string; email: string }> = [];
    let nextId = 0;
    let lockHeld = false;
    const lockQueue: Array<() => void> = [];
    let unprotectedReads = 0;
    let releaseUnprotectedReads: () => void = () => undefined;
    const allUnprotectedReads = new Promise<void>((resolve) => {
      releaseUnprotectedReads = resolve;
    });

    async function acquireLock(): Promise<void> {
      if (!lockHeld) {
        lockHeld = true;
        return;
      }
      await new Promise<void>((resolve) => lockQueue.push(resolve));
    }

    function releaseLock(): void {
      const next = lockQueue.shift();
      if (next) next();
      else lockHeld = false;
    }

    const database: AdminSeedDatabase = {
      async $transaction(work) {
        let acquiredLock = false;
        try {
          return await work({
            $queryRaw: async () => {
              await acquireLock();
              acquiredLock = true;
              return [];
            },
            user: {
              findFirst: async ({ where }) => {
                if (!acquiredLock) {
                  unprotectedReads += 1;
                  if (unprotectedReads === 2) releaseUnprotectedReads();
                  await allUnprotectedReads;
                }
                return admins.find((admin) => admin.email !== where.email.not) ?? null;
              },
              findUnique: async ({ where }) => (admins.some((admin) => admin.email === where.email) ? { role: 'ADMIN' } : null),
              update: async () => {
                throw new Error('takeover is off in this test');
              },
              create: async ({ data }) => {
                const admin = { id: String(++nextId), email: data.email };
                admins.push(admin);
                return admin;
              },
            },
            refreshToken: {
              updateMany: async () => {
                throw new Error('takeover is off in this test');
              },
            },
          });
        } finally {
          if (acquiredLock) releaseLock();
        }
      },
    };

    await Promise.all([
      ensureSingleAdmin(database, { email: 'first@example.test', passwordHash: 'hash', allowTakeover: false }),
      ensureSingleAdmin(database, { email: 'second@example.test', passwordHash: 'hash', allowTakeover: false }),
    ]);

    expect(admins).toHaveLength(1);
  });
});
