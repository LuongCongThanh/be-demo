import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { CodOrderFixtures } from '../../support/cod-order-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const TEST_EMAIL_DOMAIN = '@ghn-ward-mappings.e2e-test.local';
const TEST_CODE_PREFIX = 'E2GW';
const PHONE_PREFIX = '0999036';
const PATH = '/api/v1/admin/ghn-ward-mappings';
/** Phường giao hàng của `CodOrderFixtures`. */
const WARD = '26740';
const GHN_IDS = { ghnProvinceId: 1_000_001, ghnWardId: 1_003_646 };
const GHN_NAMES = { ghnProvinceName: 'Hồ Chí Minh', ghnWardName: 'P. Sài Gòn' };

/** Admin ánh xạ phường/xã sang GHN (US-1004, Ticket 129); GHN giả, luồng bàn giao lại ở `test/system/`. */
describe('Admin — GHN ward mappings (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ghn: FakeGhnClient;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let orders: CodOrderFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let buyer: TestAccount;
  let variantId: string;

  beforeAll(async () => {
    ghn = new FakeGhnClient(`E2E${randomUUID().slice(0, 8)}-`);
    ghn.catalogue.push(
      {
        province: { id: GHN_IDS.ghnProvinceId, name: GHN_NAMES.ghnProvinceName, aliases: [] },
        wards: [{ id: GHN_IDS.ghnWardId, name: GHN_NAMES.ghnWardName, aliases: [] }],
      },
      { province: { id: 1_000_002, name: 'Đồng Nai', aliases: [] }, wards: [{ id: 1_009_999, name: 'Phường Biên Hòa', aliases: [] }] },
    );
    const created = await createTestApp({ ghn });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, TEST_EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    buyer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, TEST_CODE_PREFIX);
    orders = new CodOrderFixtures(app, prisma, PHONE_PREFIX);
    const productId = await catalog.activeProduct(await catalog.category());
    variantId = await catalog.variant(productId, { price: 150_000, stock: 50 });
  });

  beforeEach(async () => {
    await prisma.ghnWardMapping.deleteMany({ where: { wardCode: WARD } });
  });

  afterAll(async () => {
    await prisma.ghnWardMapping.deleteMany({ where: { wardCode: WARD } });
    await orders.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const list = (query: Record<string, string | number>) => request(app.getHttpServer()).get(PATH).query(query).set(auth(admin.token));
  const map = (wardCode: string, body: object) => request(app.getHttpServer()).put(`${PATH}/${wardCode}`).set(auth(admin.token)).send(body);
  const mappingCount = () => prisma.ghnWardMapping.count({ where: { wardCode: WARD } });

  /** Đơn của phường 26740 kèm Cờ như worker ghi. */
  async function flaggedOrder(details: Record<string, string>, resolvedAt: Date | null = null) {
    const order = await orders.place(buyer.token, [{ variantId, quantity: 1 }]);
    await prisma.orderFlag.create({ data: { orderId: order.id, type: 'SHIPMENT_CREATION_FAILED', details, resolvedAt } });
    return order;
  }

  it('US-1004: lists unmapped wards, the most affected first, counting only open flags caused by the missing mapping [TC-SHP-035]', async () => {
    const unmapped = { error: 'USER_ERR_COMMON: sai', reason: 'ghn_ward_unmapped' };
    const twice = await flaggedOrder(unmapped);
    await prisma.orderFlag.create({ data: { orderId: twice.id, type: 'SHIPMENT_CREATION_FAILED', details: unmapped } });
    await flaggedOrder(unmapped);
    await flaggedOrder({ error: 'PHONE_INVALID: sai' });
    await flaggedOrder(unmapped, new Date());

    const response = await list({ unmapped: 'true', limit: 2 }).expect(200);

    expect(response.body.data).toHaveLength(2);
    expect(response.body.data[0]).toEqual({
      wardCode: WARD,
      wardName: 'Phường Sài Gòn',
      provinceCode: '79',
      provinceName: 'Thành phố Hồ Chí Minh',
      flaggedOrderCount: 2,
      mapping: null,
    });
    const unmappedWards = await prisma.ward.count({ where: { isActive: true, ghnMapping: { is: null } } });
    expect(response.body.meta).toEqual({ page: 1, limit: 2, total: unmappedWards, totalPages: Math.ceil(unmappedWards / 2) });
  });

  it('US-1004: a confirmed mapping keeps the GHN names, the Admin and an audit entry, and the ward leaves the unmapped list [TC-SHP-036]', async () => {
    const before = (await list({ unmapped: 'true', limit: 1 }).expect(200)).body.meta.total as number;

    const response = await map(WARD, GHN_IDS).expect(200);

    const mapping = { ...GHN_IDS, ...GHN_NAMES, verifiedById: admin.id };
    expect(response.body).toMatchObject({ wardCode: WARD, mapping });
    expect(await prisma.ghnWardMapping.findUniqueOrThrow({ where: { wardCode: WARD } })).toMatchObject(mapping);
    expect((await list({ unmapped: 'true', limit: 1 }).expect(200)).body.meta.total).toBe(before - 1);
    const everyWard = await prisma.ward.count({ where: { isActive: true } });
    expect((await list({ limit: 1 }).expect(200)).body.meta.total).toBe(everyWard);
    expect((await list({ unmapped: 'false', limit: 1 }).expect(200)).body.meta.total).toBe(everyWard);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityType: 'ghn-ward-mapping', entityId: WARD, actorUserId: admin.id } });
    expect(audit).toMatchObject({ action: 'ghn-ward-mapping.confirm', after: mapping });
  });

  it('US-1004: ids GHN does not have are 400 invalid_ghn_ward, malformed input is 400, an unknown ward is 404 [TC-SHP-037]', async () => {
    const otherProvince = await map(WARD, { ...GHN_IDS, ghnWardId: 1_009_999 }).expect(400);
    expect(otherProvince.body).toMatchObject({ code: 'invalid_ghn_ward' });
    expect((await map(WARD, { ...GHN_IDS, ghnProvinceId: 5 }).expect(400)).body).toMatchObject({ code: 'invalid_ghn_ward' });
    for (const body of [
      {},
      { ghnProvinceId: 1 },
      { ...GHN_IDS, ghnWardId: 0 },
      { ...GHN_IDS, ghnWardId: 'x' },
      { ...GHN_IDS, ghnWardName: 'Tự đặt' },
    ]) {
      await map(WARD, body).expect(400);
    }
    await list({ unmapped: 'yes' }).expect(400);
    await map('99999', GHN_IDS).expect(404);
    await map('abc', GHN_IDS).expect(404);
    expect(await mappingCount()).toBe(0);
  });

  it.each(['unavailable', 'denied'] as const)(
    'US-1004: when GHN is %s the mapping cannot be checked: 503, nothing saved [TC-SHP-038]',
    async (failure) => {
      ghn.lookupFailures.push(failure);

      await map(WARD, GHN_IDS).expect(503);

      expect(await mappingCount()).toBe(0);
    },
  );

  it('US-1004: only the Admin may read or change mappings [TC-SHP-040]', async () => {
    const server = app.getHttpServer();
    await request(server).get(PATH).expect(401);
    await request(server).put(`${PATH}/${WARD}`).send(GHN_IDS).expect(401);
    for (const { token } of [staff, buyer]) {
      await request(server).get(PATH).set(auth(token)).expect(403);
      await request(server).put(`${PATH}/${WARD}`).set(auth(token)).send(GHN_IDS).expect(403);
    }
    expect(await mappingCount()).toBe(0);
  });
});
