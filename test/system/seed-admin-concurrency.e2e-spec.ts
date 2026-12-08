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

    const adminRole = await prisma.role.findUnique({ where: { name: 'Admin' }, select: { id: true } });
    if (!adminRole) throw new Error('Admin system role is missing from the e2e database');

    try {
      await prisma.user.updateMany({
        where: { id: { in: existingAdmins.map((admin) => admin.id) } },
        data: { role: 'CUSTOMER' },
      });

      await Promise.all(emails.map((email) => ensureSingleAdmin(prisma, email, 'unused-test-hash', adminRole.id)));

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
