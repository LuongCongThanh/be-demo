import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { ensureSingleAdmin } from '../../prisma/seed-admin.js';
import { withSeedLock } from '../../prisma/seed-lock.js';
import { createTestApp } from '../support/create-test-app.js';

describe('Admin seed concurrency (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates only one Admin when distinct bootstrap emails run concurrently', async () => {
    const emails = [`seed-race-a-${randomUUID()}@example.test`, `seed-race-b-${randomUUID()}@example.test`];
    const existingAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    expect(existingAdmins.length).toBeGreaterThan(0);

    try {
      await prisma.user.updateMany({
        where: { id: { in: existingAdmins.map((admin) => admin.id) } },
        data: { role: 'CUSTOMER' },
      });

      await Promise.all(emails.map((email) => ensureSingleAdmin(prisma, { email, passwordHash: 'unused-test-hash', allowTakeover: false })));

      const admins = await prisma.user.findMany({
        where: { role: 'ADMIN' },
        select: { email: true },
      });
      expect(admins).toHaveLength(1);
      expect(emails).toContain(admins[0].email);
    } finally {
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
      await prisma.user.updateMany({
        where: { id: { in: existingAdmins.map((admin) => admin.id) } },
        data: { role: 'ADMIN' },
      });
    }
  });

  it('moves the existing Admin to a new bootstrap email and password outside production', async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { role: 'ADMIN' },
      select: { id: true, email: true, passwordHash: true, sessionVersion: true },
    });
    const email = `seed-takeover-${randomUUID()}@example.test`;
    const refreshToken = await prisma.refreshToken.create({
      data: { userId: admin.id, tokenHash: `seed-takeover-${randomUUID()}`, expiresAt: new Date(Date.now() + 60_000) },
    });

    try {
      const result = await ensureSingleAdmin(prisma, { email, passwordHash: 'takeover-test-hash', allowTakeover: true });

      expect(result).toEqual({ status: 'renamed', previousEmail: admin.email, email });
      const moved = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } });
      expect(moved).toMatchObject({ email, role: 'ADMIN', passwordHash: 'takeover-test-hash', sessionVersion: admin.sessionVersion + 1 });
      const revoked = await prisma.refreshToken.findUniqueOrThrow({ where: { id: refreshToken.id } });
      expect(revoked.revokedAt).not.toBeNull();
    } finally {
      await prisma.refreshToken.delete({ where: { id: refreshToken.id } });
      await prisma.user.update({
        where: { id: admin.id },
        data: { email: admin.email, passwordHash: admin.passwordHash, sessionVersion: admin.sessionVersion },
      });
    }
  });

  it('serializes complete seed transactions', async () => {
    let activeSeeds = 0;
    let maxActiveSeeds = 0;
    const runSeed = () =>
      withSeedLock(prisma, async () => {
        activeSeeds += 1;
        maxActiveSeeds = Math.max(maxActiveSeeds, activeSeeds);
        await new Promise((resolve) => setTimeout(resolve, 50));
        activeSeeds -= 1;
      });

    await Promise.all([runSeed(), runSeed()]);

    expect(maxActiveSeeds).toBe(1);
  });
});
