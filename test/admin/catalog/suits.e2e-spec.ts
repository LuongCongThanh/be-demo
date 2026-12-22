import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2ESUIT';
const EMAIL_DOMAIN = '@suits.e2e-test.local';

describe('Admin — suits linking jacket, trousers and waistcoat (e2e)', () => {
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
  const auth = (token = adminToken) => ({ Authorization: `Bearer ${token}` });
  const patch = (productId: string, body: Record<string, unknown>) =>
    request(server()).patch(`/api/v1/admin/products/${productId}`).set(auth()).send(body);
  const post = (path: string) => request(server()).post(`/api/v1/admin/products/${path}`).set(auth());
  const status = async (productId: string) => (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).status;
  const publish = (productId: string) => patch(productId, { status: 'ACTIVE' });

  /** Áo vest, Quần âu `ACTIVE` bán được; Áo vest có thêm May đo hợp lệ để tự nó còn hợp lệ khi mất Hàng có sẵn. */
  async function sellableParts() {
    const jacket = await catalog.garment('JACKET', { bespoke: true });
    const trousers = await catalog.garment('TROUSERS');
    return { jacket, trousers };
  }

  /** Bộ vest `ACTIVE` chỉ Hàng có sẵn, có Áo vest, Quần âu và Gile. */
  async function activeReadyToWearSuit() {
    const { jacket, trousers } = await sellableParts();
    const waistcoat = await catalog.garment('WAISTCOAT');
    const suitId = await catalog.suit();
    await catalog.linkSuit(suitId, [jacket.productId, trousers.productId, waistcoat.productId]).expect(200);
    await catalog.productImages(suitId, 3);
    await publish(suitId).expect(200);
    return { suitId, jacket, trousers, waistcoat };
  }

  describe('links', () => {
    it('BR-CAT-26.2: PUT links one jacket, one trousers and one waistcoat; the admin detail returns them [TC-SUIT-001]', async () => {
      const { jacket, trousers } = await sellableParts();
      const waistcoat = await catalog.garment('WAISTCOAT', { status: 'DRAFT' });
      const suitId = await catalog.suit();

      const res = await catalog.linkSuit(suitId, [waistcoat.productId, trousers.productId, jacket.productId]).expect(200);

      const expected = [
        { garmentType: 'JACKET', productId: jacket.productId },
        { garmentType: 'TROUSERS', productId: trousers.productId },
        { garmentType: 'WAISTCOAT', productId: waistcoat.productId },
      ];
      expect(res.body).toEqual({ components: expected });
      const detail = await request(server()).get(`/api/v1/admin/products/${suitId}`).set(auth(staffToken)).expect(200);
      expect(detail.body).toMatchObject({ garmentType: 'SUIT', variants: [], suitComponents: expected });
      await catalog.linkSuit(suitId, []).expect(200, { components: [] });
    });

    it('STAFF cannot change the links [TC-SUIT-001]', async () => {
      const suitId = await catalog.suit();
      await request(server()).put(`/api/v1/admin/products/${suitId}/suit-components`).set(auth(staffToken)).send({ productIds: [] }).expect(403);
    });

    it('BR-CAT-26.2: a wrong garment type, a second jacket, another gender or an unknown product is 400 [TC-SUIT-002]', async () => {
      const suitId = await catalog.suit();
      const jacket = await catalog.garment('JACKET', { status: 'DRAFT' });
      const secondJacket = await catalog.garment('JACKET', { status: 'DRAFT' });
      const shirt = await catalog.garment('SHIRT', { status: 'DRAFT' });
      const womenTrousers = await catalog.garment('TROUSERS', { status: 'DRAFT', gender: 'WOMEN' });
      const otherSuit = await catalog.suit();

      await catalog.linkSuit(suitId, [shirt.productId]).expect(400);
      await catalog.linkSuit(suitId, [otherSuit]).expect(400);
      const twice = await catalog.linkSuit(suitId, [jacket.productId, secondJacket.productId]).expect(400);
      expect(twice.body.message).toMatch(/at most one JACKET/);
      const gender = await catalog.linkSuit(suitId, [womenTrousers.productId]).expect(400);
      expect(gender.body.message).toMatch(/gender WOMEN/);
      await catalog.linkSuit(suitId, [jacket.productId, randomUUID()]).expect(400);
      await catalog.linkSuit(suitId, [randomUUID(), randomUUID(), randomUUID(), randomUUID()]).expect(400);
      expect(await prisma.suitComponent.count({ where: { suitId } })).toBe(0);
    });

    it('BR-CAT-26.1: only a suit links components; an unknown suit is 404 [TC-SUIT-002]', async () => {
      const jacket = await catalog.garment('JACKET', { status: 'DRAFT' });
      const trousers = await catalog.garment('TROUSERS', { status: 'DRAFT' });
      await catalog.linkSuit(jacket.productId, [trousers.productId]).expect(400);
      await catalog.linkSuit(randomUUID(), []).expect(404);
    });
  });

  describe('a suit has no variants; links keep type and gender', () => {
    it('BR-CAT-26.1: adding a variant to a suit is 400 [TC-SUIT-003]', async () => {
      const suitId = await catalog.suit();
      const res = await post(`${suitId}/variants`)
        .send({
          sku: `${CODE_PREFIX}-${randomUUID().slice(0, 8).toUpperCase()}`,
          sizeId: await catalog.size(),
          colorId: await catalog.color(),
          price: 1_000_000,
        })
        .expect(400);
      expect(res.body.message).toMatch(/no variants of its own/);
    });

    it('Q5: a linked component and a suit with components cannot change garment type or gender [TC-SUIT-003]', async () => {
      const jacket = await catalog.garment('JACKET', { status: 'DRAFT' });
      const suitId = await catalog.suit();
      await catalog.linkSuit(suitId, [jacket.productId]).expect(200);

      await patch(jacket.productId, { garmentType: 'WAISTCOAT' }).expect(400);
      await patch(jacket.productId, { gender: 'WOMEN' }).expect(400);
      await patch(suitId, { gender: 'WOMEN' }).expect(400);
      await patch(jacket.productId, { name: `${CODE_PREFIX} renamed ${randomUUID()}` }).expect(200);
    });

    it('Q5: a product with variants cannot become a suit [TC-SUIT-003]', async () => {
      const shirt = await catalog.garment('SHIRT');
      await patch(shirt.productId, { garmentType: 'SUIT', fit: null }).expect(400);
    });
  });

  describe('draft and publish', () => {
    it('BR-CAT-28.2: a draft suit saves with only a jacket; publishing it ready-to-wear only is 400 [TC-SUIT-004]', async () => {
      const { jacket } = await sellableParts();
      const suitId = await catalog.suit();
      await catalog.linkSuit(suitId, [jacket.productId]).expect(200);
      await catalog.productImages(suitId, 3);
      const res = await publish(suitId).expect(400);
      expect(res.body.message).toMatch(/a linked TROUSERS/);
      expect(await status(suitId)).toBe('DRAFT');
    });

    it('BR-CAT-26.3: a draft trousers is not enough to publish [TC-SUIT-004]', async () => {
      const { jacket } = await sellableParts();
      const trousers = await catalog.garment('TROUSERS', { status: 'DRAFT' });
      const suitId = await catalog.suit();
      await catalog.linkSuit(suitId, [jacket.productId, trousers.productId]).expect(200);
      await catalog.productImages(suitId, 3);
      const res = await publish(suitId).expect(400);
      expect(res.body.message).toMatch(/an ACTIVE TROUSERS with valid ready-to-wear/);
    });

    it('BR-CAT-29.2: full links but 2 suit images is 400 though the components have images; 3 images publish without weight [TC-SUIT-004]', async () => {
      const { jacket, trousers } = await sellableParts();
      const suitId = await catalog.suit();
      await catalog.linkSuit(suitId, [jacket.productId, trousers.productId]).expect(200);
      await catalog.productImages(suitId, 2);
      const short = await publish(suitId).expect(400);
      expect(short.body.message).toMatch(/at least 3 images/);

      await prisma.productImage.create({ data: { productId: suitId, storageKey: `products/${suitId}/${randomUUID()}`, sortOrder: 9 } });
      const res = await publish(suitId).expect(200);
      expect(res.body).toMatchObject({ status: 'ACTIVE', weightGrams: null, fit: null });
    });

    it('BR-CAT-20.3, 25.1: a bespoke-only suit with a price from, a visible fabric and 3 images publishes; its detail lists lapel styles [TC-SUIT-006]', async () => {
      const suitId = await catalog.suit({ readyToWear: false, bespokePriceFrom: 6_500_000 });
      await catalog.listFabric(suitId);
      await catalog.productImages(suitId, 3);
      await publish(suitId).expect(200);

      const detail = await request(server()).get(`/api/v1/products/${suitId}`).expect(200);
      expect(detail.body.bespoke).toMatchObject({ enabled: true, priceFrom: 6_500_000 });
      expect(detail.body.bespoke.options.lapelStyles).toEqual(expect.any(Array));
      expect(detail.body.suitComponents).toEqual([]);
    });
  });

  describe('an operation on a component (BR-CAT-20.5)', () => {
    it('archiving the trousers, turning off the jacket ready-to-wear or archiving its last variant is 400 for a ready-to-wear-only suit [TC-SUIT-005]', async () => {
      const { suitId, jacket, trousers } = await activeReadyToWearSuit();

      const archived = await post(`${trousers.productId}/archive`).expect(400);
      expect(archived.body.message).toMatch(/leaves ACTIVE suits without a valid offering/);
      expect((await patch(jacket.productId, { readyToWear: { enabled: false } }).expect(400)).body.message).toMatch(
        /leaves ACTIVE suits without a valid offering/,
      );
      expect((await post(`${jacket.productId}/variants/${jacket.variantId}/archive`).expect(400)).body.message).toMatch(
        /leaves ACTIVE suits without a valid offering/,
      );
      expect((await patch(jacket.productId, { fit: null }).expect(400)).body.message).toMatch(/leaves ACTIVE suits without a valid offering/);
      await catalog.linkSuit(suitId, [jacket.productId]).expect(400);

      expect(await status(trousers.productId)).toBe('ACTIVE');
      expect(await status(suitId)).toBe('ACTIVE');
    });

    it('Q4: archiving the waistcoat is allowed [TC-SUIT-005]', async () => {
      const { suitId, waistcoat } = await activeReadyToWearSuit();
      await post(`${waistcoat.productId}/archive`).expect(200);
      expect(await status(suitId)).toBe('ACTIVE');
    });

    it('the same operation is allowed when the suit still has a valid bespoke; the suit then sells bespoke only [TC-SUIT-005]', async () => {
      const { jacket, trousers } = await sellableParts();
      const suitId = await catalog.suit({ bespokePriceFrom: 7_000_000 });
      await catalog.listFabric(suitId);
      await catalog.linkSuit(suitId, [jacket.productId, trousers.productId]).expect(200);
      await catalog.productImages(suitId, 3);
      await publish(suitId).expect(200);

      await post(`${trousers.productId}/archive`).expect(200);
      expect(await status(suitId)).toBe('ACTIVE');
      const detail = await request(server()).get(`/api/v1/products/${suitId}`).expect(200);
      expect(detail.body.suitComponents).toEqual([]);
    });
  });

  describe('audit (ADR 0005, ticket 89)', () => {
    /** Các dòng audit của một bản ghi, theo thứ tự ghi. */
    const auditRows = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const adminId = async () => (await prisma.user.findFirstOrThrow({ where: { email: { endsWith: EMAIL_DOMAIN }, role: 'ADMIN' } })).id;

    it('TC-AUD-017: replacing the components adds one row on the suit; a refused list adds none', async () => {
      const { jacket, trousers } = await sellableParts();
      const suitId = await catalog.suit();
      await catalog.linkSuit(suitId, [jacket.productId]).expect(200);
      await catalog.linkSuit(suitId, [trousers.productId, jacket.productId]).expect(200);
      await catalog.linkSuit(suitId, [suitId]).expect(400);

      const rows = (await auditRows(suitId)).filter(({ action }) => action === 'suit.components-set');
      expect(rows).toHaveLength(2);
      const actor = await adminId();
      expect(rows.every((row) => row.entityType === 'product' && row.actorUserId === actor)).toBe(true);
      expect(rows[0]).toMatchObject({ before: { componentIds: [] }, after: { componentIds: [jacket.productId] } });
      expect(rows[1]).toMatchObject({ after: { componentIds: [jacket.productId, trousers.productId].sort() } });
    });
  });
});
