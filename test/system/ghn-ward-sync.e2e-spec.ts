import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { GhnWardSyncService } from '#src/modules/fulfillment/services/ghn-ward-sync.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { SyncGhnWardsModule } from '#src/sync-ghn-wards.module.js';
import { createTestUser } from '../support/create-test-user.js';

const EMAIL_DOMAIN = '@ghn-ward-sync.e2e-test.local';
const WARDS = ['26740', '26743'];

/** Module của lệnh `npm run ghn:sync-wards` trên DB thật, chỉ thay GHN (Ticket 129). */
describe('GHN ward sync (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let ghn: FakeGhnClient;
  let sync: GhnWardSyncService;

  const cleanup = async () => {
    await prisma.ghnWardMapping.deleteMany({ where: { wardCode: { in: WARDS } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } });
  };

  beforeAll(async () => {
    ghn = new FakeGhnClient(randomUUID());
    moduleRef = await Test.createTestingModule({ imports: [SyncGhnWardsModule] })
      .overrideProvider(GhnClient)
      .useValue(ghn)
      .compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    sync = moduleRef.get(GhnWardSyncService, { strict: false });
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await moduleRef.close();
  });

  const mappingOf = (wardCode: string) => prisma.ghnWardMapping.findUnique({ where: { wardCode } });

  it('US-1004: stores the wards GHN has under the same name, repeats without change and never touches an Admin mapping [TC-SHP-034]', async () => {
    const names = await prisma.ward.findMany({ where: { code: { in: WARDS } }, orderBy: { code: 'asc' }, select: { name: true } });
    ghn.catalogue.push({
      province: { id: 1_000_001, name: 'Hồ Chí Minh', aliases: [] },
      wards: names.map(({ name }, index) => ({ id: 1_003_000 + index, name, aliases: [] })),
    });

    const first = await sync.sync();

    expect(first.created).toBe(2);
    expect(await mappingOf('26740')).toMatchObject({
      ghnProvinceId: 1_000_001,
      ghnProvinceName: 'Hồ Chí Minh',
      ghnWardId: 1_003_000,
      ghnWardName: names[0]!.name,
      verifiedById: null,
    });
    expect(await sync.sync()).toMatchObject({ created: 0, updated: 0 });

    const admin = await createTestUser(prisma, { emailDomain: EMAIL_DOMAIN, emailSuffix: 'admin-', role: 'ADMIN' });
    await prisma.ghnWardMapping.update({ where: { wardCode: '26740' }, data: { ghnWardId: 7, verifiedById: admin.id } });
    ghn.catalogue[0]!.wards = ghn.catalogue[0]!.wards.map((ward) => ({ ...ward, id: ward.id + 100 }));

    const third = await sync.sync();

    expect(third).toMatchObject({ created: 0, updated: 1 });
    expect(await mappingOf('26740')).toMatchObject({ ghnWardId: 7, verifiedById: admin.id });
    expect(await mappingOf('26743')).toMatchObject({ ghnWardId: 1_003_101 });
  });
});
