import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2EPFAB';
const EMAIL_DOMAIN = '@product-fabrics.e2e-test.local';

describe('Admin — fabric list of a bespoke product (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let adminToken: string;
  let staffToken: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    adminToken = (await accounts.create('ADMIN')).token;
    staffToken = (await accounts.create('STAFF')).token;
    catalog = new CatalogFixtures(app, prisma, adminToken, CODE_PREFIX);
  });

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const putFabrics = (productId: string, fabricIds: string[], token = adminToken) =>
    request(server()).put(`/api/v1/admin/products/${productId}/fabrics`).set(auth(token)).send({ fabricIds });
  const patchProduct = (productId: string, body: Record<string, unknown>) =>
    request(server()).patch(`/api/v1/admin/products/${productId}`).set(auth(adminToken)).send(body);
  const hideFabric = (fabricId: string, isHidden = true) =>
    request(server()).patch(`/api/v1/admin/fabrics/${fabricId}`).set(auth(adminToken)).send({ isHidden });
  const status = async (productId: string) => (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).status;
  const listed = async (productId: string) =>
    (await prisma.productFabric.findMany({ where: { productId }, select: { fabricId: true } })).map((row) => row.fabricId).sort();

  /** Nháp chỉ May đo (Áo vest Nam), có Giá từ, chưa Vải, chưa ảnh, không cân nặng, không Biến thể. */
  async function bespokeDraft(): Promise<string> {
    const res = await request(server())
      .post('/api/v1/admin/products')
      .set(auth(adminToken))
      .send({
        name: `${CODE_PREFIX} ${randomUUID()}`,
        categoryId: await catalog.category(),
        gender: 'MEN',
        garmentType: 'JACKET',
        readyToWear: { enabled: false },
        bespoke: { enabled: true, priceFrom: 4_500_000 },
      })
      .expect(201);
    catalog.productIds.push(res.body.id);
    return res.body.id as string;
  }

  /** Sản phẩm `ACTIVE` chỉ May đo với đúng một Vải đang hiện. */
  async function activeBespokeOnly(): Promise<{ productId: string; fabricId: string }> {
    const productId = await bespokeDraft();
    const fabricId = await catalog.fabric();
    await putFabrics(productId, [fabricId]).expect(200);
    await catalog.productImages(productId, 3);
    await patchProduct(productId, { status: 'ACTIVE' }).expect(200);
    return { productId, fabricId };
  }

  describe('the list', () => {
    it('BR-CAT-25.2: PUT replaces the list and the admin detail returns bespoke.fabricIds [TC-FAB-006]', async () => {
      const productId = await bespokeDraft();
      const [a, b, c] = [await catalog.fabric(), await catalog.fabric(), await catalog.fabric()];

      const first = await putFabrics(productId, [a, b, a]).expect(200);
      expect([...first.body.fabricIds].sort()).toEqual([a, b].sort());
      await putFabrics(productId, [b, c]).expect(200);
      expect(await listed(productId)).toEqual([b, c].sort());

      const detail = await request(server()).get(`/api/v1/admin/products/${productId}`).set(auth(staffToken)).expect(200);
      expect([...detail.body.bespoke.fabricIds].sort()).toEqual([b, c].sort());
    });

    it('BR-CAT-24.3: a hidden fabric cannot be added; one already listed stays when the list is saved again [TC-FAB-006]', async () => {
      const productId = await bespokeDraft();
      const [kept, other] = [await catalog.fabric(), await catalog.fabric()];
      await putFabrics(productId, [kept]).expect(200);
      await hideFabric(kept).expect(200);
      const hidden = await catalog.fabric({ isHidden: true });

      await putFabrics(productId, [kept, hidden]).expect(400);
      expect(await listed(productId)).toEqual([kept]);
      await putFabrics(productId, [kept, other]).expect(200);
      expect(await listed(productId)).toEqual([kept, other].sort());
    });

    it('BR-CAT-25.2: an unknown fabric id is 400, an unknown product is 404, STAFF cannot write [TC-FAB-006]', async () => {
      const productId = await bespokeDraft();
      await putFabrics(productId, [randomUUID()]).expect(400);
      await putFabrics(productId, ['not-a-uuid']).expect(400);
      await putFabrics(randomUUID(), []).expect(404);
      await putFabrics(productId, [], staffToken).expect(403);
    });

    it('BR-CAT-25.2, Q9: the list can be edited while bespoke is off [TC-FAB-006]', async () => {
      const productId = await catalog.draftProduct();
      const fabricId = await catalog.fabric();
      await putFabrics(productId, [fabricId]).expect(200);
      expect(await listed(productId)).toEqual([fabricId]);
    });
  });

  describe('BR-CAT-20.5: keeping an ACTIVE product valid', () => {
    it('BR-CAT-20.5: removing the last visible fabric of an ACTIVE bespoke-only product is 400 and the list stays [TC-FAB-007]', async () => {
      const { productId, fabricId } = await activeBespokeOnly();
      await putFabrics(productId, []).expect(400);
      expect(await listed(productId)).toEqual([fabricId]);

      const second = await catalog.fabric();
      await putFabrics(productId, [second]).expect(200);
      expect(await listed(productId)).toEqual([second]);
    });

    it('BR-CAT-20.5: hiding the last visible fabric of an ACTIVE bespoke-only product is 400 and it stays visible [TC-FAB-007]', async () => {
      const { productId, fabricId } = await activeBespokeOnly();
      await hideFabric(fabricId).expect(400);
      expect((await prisma.fabric.findUniqueOrThrow({ where: { id: fabricId } })).isHidden).toBe(false);
      expect(await status(productId)).toBe('ACTIVE');

      await putFabrics(productId, [fabricId, await catalog.fabric()]).expect(200);
      await hideFabric(fabricId).expect(200);
    });

    it('BR-CAT-20.5: the hide is allowed when ready-to-wear stays valid or the product is not ACTIVE [TC-FAB-007]', async () => {
      const both = await catalog.activeProduct(undefined, { publishable: true });
      await patchProduct(both, { bespoke: { enabled: true, priceFrom: 2_000_000 } }).expect(200);
      const shared = await catalog.listFabric(both);
      const draft = await bespokeDraft();
      await putFabrics(draft, [shared]).expect(200);

      await hideFabric(shared).expect(200);
      expect(await status(both)).toBe('ACTIVE');
    });

    it('BR-CAT-20.5: a publish that races a fabric hide waits for it and is 400; the product stays DRAFT [TC-FAB-007]', async () => {
      const productId = await bespokeDraft();
      const fabricId = await catalog.fabric();
      await putFabrics(productId, [fabricId]).expect(200);
      await catalog.productImages(productId, 3);

      let publish: Promise<request.Response> | undefined;
      await prisma.$transaction(
        async (tx) => {
          await tx.fabric.update({ where: { id: fabricId }, data: { isHidden: true } });
          publish = patchProduct(productId, { status: 'ACTIVE' }).then((res) => res);
          // Ẩn Vải chưa commit: lệnh đăng bán phải chờ khoá chia sẻ của Vải, không được đọc bản cũ.
          await new Promise((resolve) => setTimeout(resolve, 500));
        },
        { timeout: 10_000 },
      );
      expect((await publish!).status).toBe(400);
      expect(await status(productId)).toBe('DRAFT');
    });
  });

  describe('publishing (BR-CAT-28, BR-CAT-29)', () => {
    it('BR-CAT-28.2: a bespoke DRAFT saves and edits without any fabric [TC-FAB-008]', async () => {
      const productId = await bespokeDraft();
      await patchProduct(productId, { description: 'Áo vest may đo' }).expect(200);
      expect(await listed(productId)).toEqual([]);
      expect(await status(productId)).toBe('DRAFT');
    });

    it('BR-CAT-20.3: publishing without a visible fabric is 400, even with 3 images [TC-FAB-008]', async () => {
      const productId = await bespokeDraft();
      await catalog.productImages(productId, 3);
      await patchProduct(productId, { status: 'ACTIVE' }).expect(400);

      const hidden = await catalog.fabric();
      await putFabrics(productId, [hidden]).expect(200);
      await hideFabric(hidden).expect(200);
      await patchProduct(productId, { status: 'ACTIVE' }).expect(400);
      expect(await status(productId)).toBe('DRAFT');
    });

    it('BR-CAT-29.2: fabric images do not count; fewer than 3 product images is 400 [TC-FAB-008]', async () => {
      const productId = await bespokeDraft();
      const fabricId = await catalog.fabric();
      await prisma.fabric.update({ where: { id: fabricId }, data: { imageStorageKey: `fabrics/${fabricId}/${randomUUID()}` } });
      await putFabrics(productId, [fabricId]).expect(200);
      await catalog.productImages(productId, 2);
      await patchProduct(productId, { status: 'ACTIVE' }).expect(400);
      expect(await status(productId)).toBe('DRAFT');
    });

    it('BR-CAT-20.3, 29.1: price from, a visible fabric and 3 images publish with no variant and no weight [TC-FAB-008]', async () => {
      const { productId } = await activeBespokeOnly();
      const stored = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
      expect(stored).toMatchObject({ status: 'ACTIVE', weightGrams: null });
      expect(await prisma.productVariant.count({ where: { productId } })).toBe(0);
    });
  });

  describe('audit (ADR 0005, ticket 89)', () => {
    /** Các dòng audit của một bản ghi, theo thứ tự ghi. */
    const auditRows = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const adminId = async () => (await prisma.user.findFirstOrThrow({ where: { email: { endsWith: EMAIL_DOMAIN }, role: 'ADMIN' } })).id;

    it('TC-AUD-018: replacing the fabric list adds one row on the product; the same list again records empty changes', async () => {
      const productId = await bespokeDraft();
      const [a, b] = [await catalog.fabric(), await catalog.fabric()];
      await putFabrics(productId, [a]).expect(200);
      await putFabrics(productId, [b, a]).expect(200);
      await putFabrics(productId, [a, b]).expect(200);

      const rows = (await auditRows(productId)).filter(({ action }) => action === 'product.fabrics-set');
      const actor = await adminId();
      expect(rows.every((row) => row.entityType === 'product' && row.actorUserId === actor)).toBe(true);
      expect(rows.map(({ before, after }) => ({ before, after }))).toEqual([
        { before: { fabricIds: [] }, after: { fabricIds: [a] } },
        { before: { fabricIds: [a] }, after: { fabricIds: [a, b].sort() } },
        { before: {}, after: {} },
      ]);
    });

    it('TC-AUD-019: an unknown or hidden fabric (400) adds no row', async () => {
      const productId = await bespokeDraft();
      const hidden = await catalog.fabric({ isHidden: true });
      await putFabrics(productId, [randomUUID()]).expect(400);
      await putFabrics(productId, [hidden]).expect(400);
      expect((await auditRows(productId)).filter(({ action }) => action === 'product.fabrics-set')).toEqual([]);
    });
  });
});
