import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { CatalogFixtures, createCategoryFixture } from '../../support/catalog-fixtures.js';
import { createTestUser } from '../../support/create-test-user.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';

// Prefix cố định cho mọi product/category tạo trong file này — dùng để
// cleanup ở afterAll (startsWith), tránh dữ liệu test cộng dồn qua các lần chạy.
const TEST_NAME_PREFIX = 'ProductsAdminE2E';
const TEST_EMAIL_DOMAIN = '@products-admin.e2e-test.local';
const CODE_PREFIX = 'E2PA';
const VALID_PASSWORD = 'Abcde@123456789';
const MISSING_ID = '00000000-0000-0000-0000-000000000000';

describe('Products — Admin CMS (e2e)', () => {
  let app: INestApplication;

  let prisma: PrismaService;

  let passwordService: PasswordService;

  let adminToken: string;

  let staffToken: string;

  let customerToken: string;

  let categoryId: string;

  let colorId: string;

  let catalog: CatalogFixtures;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    passwordService = created.moduleFixture.get(PasswordService);

    adminToken = await tokenFor('ADMIN');
    catalog = new CatalogFixtures(app, prisma, adminToken, CODE_PREFIX);
    staffToken = await tokenFor('STAFF');
    customerToken = await tokenFor('CUSTOMER');

    const category = await prisma.category.create({
      data: {
        name: `${TEST_NAME_PREFIX} category ${Date.now()}`,
        slug: `${TEST_NAME_PREFIX.toLowerCase()}-category-${Date.now()}`,
      },
    });
    categoryId = category.id;
    colorId = (await createOption('color')).id;
  });

  afterAll(async () => {
    // Món Bộ vest của `catalog.garment` (Ticket 83) có Biến thể trên size cùng tiền tố: dọn trước khi xoá size.
    await catalog.cleanup();
    const where = { product: { name: { startsWith: TEST_NAME_PREFIX } } };
    await prisma.inventory.deleteMany({ where: { variant: where } });
    await prisma.productVariant.deleteMany({ where });
    await prisma.product.deleteMany({ where: { name: { startsWith: TEST_NAME_PREFIX } } });
    await prisma.size.deleteMany({ where: { code: { startsWith: CODE_PREFIX } } });
    // Vải của `catalog.listFabric` (cùng tiền tố) giữ FK tới màu; danh sách Vải đã xoá theo Sản phẩm.
    await prisma.fabric.deleteMany({ where: { code: { startsWith: CODE_PREFIX } } });
    await prisma.color.deleteMany({ where: { code: { startsWith: CODE_PREFIX } } });
    await prisma.category.deleteMany({ where: { name: { startsWith: TEST_NAME_PREFIX } } });
    // Thao tác ghi back-office để lại audit với actor là user test; FK RESTRICT nên xoá audit trước (ticket 89).
    await prisma.auditLog.deleteMany({ where: { actor: { email: { endsWith: TEST_EMAIL_DOMAIN } } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_EMAIL_DOMAIN } } });
    await app.close();
  });

  const server = () => app.getHttpServer();

  let seq = 0;

  const unique = (label: string) => `${TEST_NAME_PREFIX} ${label} ${Date.now()}-${seq++}`;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function tokenFor(role: AccountType): Promise<string> {
    const user = await createTestUser(prisma, {
      emailDomain: TEST_EMAIL_DOMAIN,
      emailSuffix: `${role.toLowerCase()}-`,
      passwordHash: await passwordService.hash(VALID_PASSWORD),
      role,
      emailVerifiedAt: new Date(),
    });
    const res = await request(server())
      .post('/api/v1/auth/login')
      .set(CLIENT_SURFACE_HEADER, surfaceFor(role))
      .send({ email: user.email, password: VALID_PASSWORD })
      .expect(200);
    return res.body.accessToken;
  }

  async function createProduct(extra: Record<string, unknown> = {}) {
    const res = await request(server())
      .post('/api/v1/admin/products')
      .set(auth(adminToken))
      .send({ name: unique('Product'), categoryId, weightGrams: 250, gender: 'UNISEX', ...extra })
      .expect(201);
    return res.body as { id: string; status: string; publishedAt: string | null; garmentType: string | null; fit: string | null };
  }

  async function createVariant(productId: string, extra: Record<string, unknown> = {}) {
    const res = await request(server())
      .post(`/api/v1/admin/products/${productId}/variants`)
      .set(auth(adminToken))
      .send(await variantBody(extra))
      .expect(201);
    return res.body as { id: string; sku: string; status: string };
  }

  async function variantBody(extra: Record<string, unknown> = {}) {
    const sizeId = extra.sizeId ?? (await createOption('size')).id;
    return { sku: `SKU-${Date.now()}-${seq++}`, price: 150000, sizeId, colorId, ...extra };
  }

  async function createOption(kind: 'size' | 'color', extra: { isHidden?: boolean } = {}) {
    const code = `${CODE_PREFIX}${Date.now().toString(36).toUpperCase()}${seq++}`;
    return kind === 'size'
      ? prisma.size.create({ data: { code, name: code, sortOrder: seq, ...extra } })
      : prisma.color.create({ data: { code, name: code, hex: '#112233', ...extra } });
  }

  const imageKey = (productId: string) => `products/${productId}/${randomUUID()}`;

  const setStatus = (id: string, status: string) => request(server()).patch(`/api/v1/admin/products/${id}`).set(auth(adminToken)).send({ status });

  const archive = (id: string) => request(server()).post(`/api/v1/admin/products/${id}/archive`).set(auth(adminToken));

  const unarchive = (id: string) => request(server()).post(`/api/v1/admin/products/${id}/unarchive`).set(auth(adminToken));

  /** BR-CAT-20.2, BR-CAT-29: what a product needs to go ACTIVE, added only when missing: 3 images and one ACTIVE variant. */
  async function makePublishable(productId: string) {
    const missing = 3 - (await prisma.productImage.count({ where: { productId } }));
    if (missing > 0) await catalog.productImages(productId, missing);
    if ((await prisma.productVariant.count({ where: { productId, status: 'ACTIVE' } })) === 0) await createVariant(productId);
  }

  const publish = async (id: string) => {
    await makePublishable(id);
    return setStatus(id, 'ACTIVE').expect(200);
  };

  async function publishedProduct() {
    const product = await createProduct();
    await publish(product.id);
    return product;
  }

  describe('lifecycle', () => {
    it('a new product starts as DRAFT with no publishedAt', async () => {
      const product = await createProduct();
      expect(product).toMatchObject({ status: 'DRAFT', publishedAt: null });
    });

    it('status cannot be chosen at creation', async () => {
      await request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name: unique('Status'), categoryId, status: 'ACTIVE' })
        .expect(400);
    });

    it('publishing sets publishedAt once; archive + reactivate keeps the first date', async () => {
      const product = await createProduct();
      const published = await publish(product.id);
      const firstPublishedAt = published.body.publishedAt;
      expect(firstPublishedAt).toEqual(expect.any(String));

      await archive(product.id).expect(200);
      const reactivated = await unarchive(product.id).expect(200);

      expect(reactivated.body).toMatchObject({ status: 'ACTIVE', publishedAt: firstPublishedAt });
    });

    it('archive and unarchive are idempotent', async () => {
      const product = await publishedProduct();
      expect((await archive(product.id).expect(200)).body.status).toBe('ARCHIVED');
      expect((await archive(product.id).expect(200)).body.status).toBe('ARCHIVED');
      expect((await unarchive(product.id).expect(200)).body.status).toBe('ACTIVE');
      expect((await unarchive(product.id).expect(200)).body.status).toBe('ACTIVE');
    });

    it('a DRAFT can be archived directly', async () => {
      const product = await createProduct();
      expect((await archive(product.id).expect(200)).body.status).toBe('ARCHIVED');
    });

    it('moving back to DRAFT is rejected with 400', async () => {
      const active = await publishedProduct();
      await setStatus(active.id, 'DRAFT').expect(400);

      const archived = await publishedProduct();
      await archive(archived.id).expect(200);
      await setStatus(archived.id, 'DRAFT').expect(400);
    });

    it('variants can be archived and unarchived (idempotent)', async () => {
      const product = await createProduct();
      const variant = await createVariant(product.id);
      const path = `/api/v1/admin/products/${product.id}/variants/${variant.id}`;

      for (let i = 0; i < 2; i++) {
        const res = await request(server()).post(`${path}/archive`).set(auth(adminToken)).expect(200);
        expect(res.body.status).toBe('ARCHIVED');
      }
      const res = await request(server()).post(`${path}/unarchive`).set(auth(adminToken)).expect(200);
      expect(res.body.status).toBe('ACTIVE');
    });
  });

  describe('back-office reads', () => {
    it('STAFF and ADMIN can filter the admin list by any status', async () => {
      const draft = await createProduct();
      const archived = await createProduct();
      await archive(archived.id).expect(200);

      for (const token of [staffToken, adminToken]) {
        const res = await request(server())
          .get(`/api/v1/admin/products?categoryId=${categoryId}&status=DRAFT&limit=100`)
          .set(auth(token))
          .expect(200);
        const ids = res.body.data.map((p: { id: string }) => p.id);
        expect(ids).toContain(draft.id);
        expect(ids).not.toContain(archived.id);
      }
    });

    it('admin detail returns DRAFT/ARCHIVED products with every variant', async () => {
      const product = await createProduct();
      const variant = await createVariant(product.id);
      await request(server()).post(`/api/v1/admin/products/${product.id}/variants/${variant.id}/archive`).set(auth(adminToken)).expect(200);

      const res = await request(server()).get(`/api/v1/admin/products/${product.id}`).set(auth(staffToken)).expect(200);
      expect(res.body.status).toBe('DRAFT');
      expect(res.body.variants).toEqual([expect.objectContaining({ id: variant.id, status: 'ARCHIVED' })]);
    });

    it('CUSTOMER and anonymous callers cannot read the admin list', async () => {
      await request(server()).get('/api/v1/admin/products').set(auth(customerToken)).expect(403);
      await request(server()).get('/api/v1/admin/products').expect(401);
    });
  });

  describe('authorization on writes', () => {
    it('STAFF gets 403 on product writes, archive and unarchive', async () => {
      const product = await createProduct();
      const variant = await createVariant(product.id);
      const base = `/api/v1/admin/products/${product.id}`;

      await request(server()).post('/api/v1/admin/products').set(auth(staffToken)).send({}).expect(403);
      await request(server()).patch(base).set(auth(staffToken)).send({}).expect(403);
      await request(server()).post(`${base}/archive`).set(auth(staffToken)).expect(403);
      await request(server()).post(`${base}/unarchive`).set(auth(staffToken)).expect(403);
      await request(server()).post(`${base}/variants`).set(auth(staffToken)).send({}).expect(403);
      await request(server()).post(`${base}/variants/${variant.id}/archive`).set(auth(staffToken)).expect(403);
    });

    it('write routes are gone from the storefront path', async () => {
      await request(server()).post('/api/v1/products').set(auth(adminToken)).send({}).expect(404);
    });

    it('anonymous write returns 401', async () => {
      await request(server()).post('/api/v1/admin/products').send({}).expect(401);
    });
  });

  describe('garment type and fit (BR-CAT-22)', () => {
    const patch = (id: string, body: Record<string, unknown>) =>
      request(server()).patch(`/api/v1/admin/products/${id}`).set(auth(adminToken)).send(body);

    it('BR-CAT-22: a product created without garment type and fit returns null, null [TC-GARMENT-001]', async () => {
      const product = await createProduct();
      expect(product).toMatchObject({ garmentType: null, fit: null });
    });

    it('BR-CAT-22: create and update return garmentType and fit [TC-GARMENT-002]', async () => {
      const product = await createProduct({ gender: 'WOMEN', garmentType: 'SHIRT', fit: 'SLIM' });
      expect(product).toMatchObject({ garmentType: 'SHIRT', fit: 'SLIM' });

      const res = await patch(product.id, { fit: 'LOOSE' }).expect(200);
      expect(res.body).toMatchObject({ garmentType: 'SHIRT', fit: 'LOOSE' });
      const cleared = await patch(product.id, { garmentType: null, fit: null }).expect(200);
      expect(cleared.body).toMatchObject({ garmentType: null, fit: null });
    });

    it.each(['UNISEX', 'KIDS'])('BR-CAT-22: gender %s with a garment type is 400 and not saved [TC-GARMENT-003]', async (gender) => {
      const name = unique('Garment');
      await request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name, categoryId, weightGrams: 250, gender, garmentType: 'JACKET' })
        .expect(400);
      expect(await prisma.product.count({ where: { name } })).toBe(0);

      const product = await createProduct({ gender: 'MEN', garmentType: 'JACKET' });
      await patch(product.id, { gender }).expect(400);
      expect(await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({ gender: 'MEN' });
    });

    it('BR-CAT-22: a DRAFT without fit saves, ACTIVE without fit is 400, SUIT needs none [TC-GARMENT-004]', async () => {
      const shirt = await createProduct({ gender: 'MEN', garmentType: 'SHIRT' });
      await makePublishable(shirt.id);
      await setStatus(shirt.id, 'ACTIVE').expect(400);
      expect(await prisma.product.findUniqueOrThrow({ where: { id: shirt.id } })).toMatchObject({ status: 'DRAFT', fit: null });
      await patch(shirt.id, { status: 'ACTIVE', fit: 'REGULAR' }).expect(200);
      await patch(shirt.id, { fit: null }).expect(400);
      expect(await prisma.product.findUniqueOrThrow({ where: { id: shirt.id } })).toMatchObject({ status: 'ACTIVE', fit: 'REGULAR' });
      await archive(shirt.id).expect(200);

      // Ticket 83 (BR-CAT-26): Bộ vest không cần Phom; thay cho Biến thể riêng, nó cần Áo vest và Quần âu bán được.
      const suit = await createProduct({ gender: 'MEN', garmentType: 'SUIT' });
      const parts = [(await catalog.garment('JACKET')).productId, (await catalog.garment('TROUSERS')).productId];
      await catalog.linkSuit(suit.id, parts).expect(200);
      await catalog.productImages(suit.id, 3);
      await setStatus(suit.id, 'ACTIVE').expect(200);
    });

    it('BR-CAT-22: unarchive of a product without fit is 400 [TC-GARMENT-004]', async () => {
      const product = await createProduct({ gender: 'MEN', garmentType: 'SHIRT', fit: 'SLIM' });
      await publish(product.id);
      await archive(product.id).expect(200);
      await prisma.product.update({ where: { id: product.id }, data: { fit: null } });
      await request(server()).post(`/api/v1/admin/products/${product.id}/unarchive`).set(auth(adminToken)).expect(400);
      expect(await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({ status: 'ARCHIVED' });
    });

    it('BR-CAT-22: a garment type or fit outside the list is 400 [TC-GARMENT-005]', async () => {
      await request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name: unique('Bad'), categoryId, weightGrams: 250, gender: 'MEN', garmentType: 'HAT' })
        .expect(400);
      const product = await createProduct({ gender: 'MEN', garmentType: 'SHIRT' });
      await patch(product.id, { fit: 'TIGHT' }).expect(400);
    });
  });

  describe('leaf-only assignment (BR-CAT-32)', () => {
    async function categoryUnder(parentId: string | null, isVisible = true) {
      return createCategoryFixture(prisma, TEST_NAME_PREFIX, { parentId, isVisible });
    }

    it('BR-CAT-32: creating a product in a category with children returns 400 and saves nothing [TC-CATLEAF-001]', async () => {
      const parent = await categoryUnder(null);
      await categoryUnder(parent.id);
      const name = unique('OnParent');

      const res = await request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name, categoryId: parent.id, weightGrams: 250, gender: 'UNISEX' })
        .expect(400);

      expect(res.body.message).toBe('Product must be assigned to a leaf category');
      expect(await prisma.product.count({ where: { name } })).toBe(0);
    });

    it('BR-CAT-32.1: a hidden leaf under a hidden ancestor accepts a product and keeps it DRAFT [TC-CATLEAF-002]', async () => {
      const hiddenRoot = await categoryUnder(null, false);
      const hiddenLeaf = await categoryUnder(hiddenRoot.id, false);

      const product = await createProduct({ categoryId: hiddenLeaf.id });

      expect(product.status).toBe('DRAFT');
      expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).categoryId).toBe(hiddenLeaf.id);
    });

    it('BR-CAT-32: moving a product to a category with children returns 400 and keeps its category [TC-CATLEAF-003]', async () => {
      const parent = await categoryUnder(null);
      await categoryUnder(parent.id);
      const product = await createProduct();

      await request(server()).patch(`/api/v1/admin/products/${product.id}`).set(auth(adminToken)).send({ categoryId: parent.id }).expect(400);

      expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).categoryId).toBe(categoryId);
    });
  });

  describe('product and variant CRUD', () => {
    it('creating with a non-existent categoryId returns 404', async () => {
      await request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name: unique('NoCat'), categoryId: MISSING_ID, weightGrams: 250, gender: 'UNISEX' })
        .expect(404);
    });

    it('creating with a duplicate name returns 409', async () => {
      const name = unique('Duplicate');
      await createProduct({ name });
      await request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name, categoryId, weightGrams: 250, gender: 'UNISEX' })
        .expect(409);
    });

    it('PATCH with an explicit null name returns 400, not 500', async () => {
      const product = await createProduct();
      await request(server()).patch(`/api/v1/admin/products/${product.id}`).set(auth(adminToken)).send({ name: null }).expect(400);
    });

    it('creating a variant atomically creates an inventory row (quantity=0)', async () => {
      const product = await createProduct();
      const variant = await createVariant(product.id);

      const inventory = await prisma.inventory.findUnique({ where: { variantId: variant.id } });
      expect(inventory).toMatchObject({ variantId: variant.id, quantity: 0 });
      // Ticket 88: no reserved counter on the stock row; a new Variant has no reservation.
      expect(inventory).not.toHaveProperty('reservedQuantity');
      await expect(prisma.inventoryReservation.count({ where: { variantId: variant.id } })).resolves.toBe(0);
    });

    it('creating a variant with a duplicate sku returns 409', async () => {
      const product = await createProduct();
      const { sku } = await createVariant(product.id);

      await request(server())
        .post(`/api/v1/admin/products/${product.id}/variants`)
        .set(auth(adminToken))
        .send(await variantBody({ sku }))
        .expect(409);
    });

    it('variant routes return 404 when the variant belongs to a different product', async () => {
      const owner = await createProduct();
      const other = await createProduct();
      const variant = await createVariant(owner.id);

      await request(server()).patch(`/api/v1/admin/products/${other.id}/variants/${variant.id}`).set(auth(adminToken)).send({ price: 1 }).expect(404);
      await request(server()).post(`/api/v1/admin/products/${other.id}/variants/${variant.id}/archive`).set(auth(adminToken)).expect(404);
    });
  });

  describe('variant rules (BR-CAT-02..06)', () => {
    it.each([0, -1, 100.5])('price %s is rejected with 400', async (price) => {
      const product = await createProduct();
      await request(server())
        .post(`/api/v1/admin/products/${product.id}/variants`)
        .set(auth(adminToken))
        .send(await variantBody({ price }))
        .expect(400);
    });

    it.each(['abc', 'TSHIRT_M', 'TSHIRT M'])('SKU %s is rejected with 400', async (sku) => {
      const product = await createProduct();
      await request(server())
        .post(`/api/v1/admin/products/${product.id}/variants`)
        .set(auth(adminToken))
        .send(await variantBody({ sku }))
        .expect(400);
    });

    it('a SKU already used on another product returns 409', async () => {
      const { sku } = await createVariant((await createProduct()).id);
      const other = await createProduct();
      await request(server())
        .post(`/api/v1/admin/products/${other.id}/variants`)
        .set(auth(adminToken))
        .send(await variantBody({ sku }))
        .expect(409);
    });

    it('a duplicate size × color on the same product returns 409', async () => {
      const product = await createProduct();
      const size = await createOption('size');
      await createVariant(product.id, { sizeId: size.id });
      await request(server())
        .post(`/api/v1/admin/products/${product.id}/variants`)
        .set(auth(adminToken))
        .send(await variantBody({ sizeId: size.id }))
        .expect(409);
    });

    it('an unknown or hidden size/color is rejected for a new variant', async () => {
      const product = await createProduct();
      const hiddenSize = await createOption('size', { isHidden: true });
      const hiddenColor = await createOption('color', { isHidden: true });

      for (const extra of [{ sizeId: MISSING_ID }, { colorId: MISSING_ID }, { sizeId: hiddenSize.id }, { colorId: hiddenColor.id }]) {
        await request(server())
          .post(`/api/v1/admin/products/${product.id}/variants`)
          .set(auth(adminToken))
          .send(await variantBody(extra))
          .expect(400);
      }
    });

    it('SKU cannot be changed after creation', async () => {
      const product = await createProduct();
      const variant = await createVariant(product.id);
      await request(server())
        .patch(`/api/v1/admin/products/${product.id}/variants/${variant.id}`)
        .set(auth(adminToken))
        .send({ sku: 'NEW-SKU-123' })
        .expect(400);
    });

    it('price is returned as an integer number', async () => {
      const product = await createProduct();
      const variant = await createVariant(product.id, { price: 199000 });
      expect(variant).toMatchObject({ price: 199000 });

      const updated = await request(server())
        .patch(`/api/v1/admin/products/${product.id}/variants/${variant.id}`)
        .set(auth(adminToken))
        .send({ price: 249000 })
        .expect(200);
      expect(updated.body.price).toBe(249000);
    });

    it('BR-CAT-06: weightGrams must be > 0 and an integer when sent', async () => {
      for (const weightGrams of [0, 1.5]) {
        await request(server())
          .post('/api/v1/admin/products')
          .set(auth(adminToken))
          .send({ name: unique('Weight'), categoryId, weightGrams, gender: 'UNISEX' })
          .expect(400);
      }
    });
  });

  describe('offerings and optional weight (ADR 0019)', () => {
    const create = (extra: Record<string, unknown>) =>
      request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name: unique('Offer'), categoryId, gender: 'UNISEX', ...extra });
    const patchProduct = (id: string, body: Record<string, unknown>) =>
      request(server()).patch(`/api/v1/admin/products/${id}`).set(auth(adminToken)).send(body);

    it('BR-CAT-28.3: enabled null on either offering is 400 on create and update, not 500 [TC-OFFER-001]', async () => {
      for (const body of [{ readyToWear: { enabled: null } }, { bespoke: { enabled: null } }]) {
        await create({ weightGrams: 250, ...body }).expect(400);
      }
      const created = await create({ weightGrams: 250 }).expect(201);
      for (const body of [{ readyToWear: { enabled: null } }, { bespoke: { enabled: null } }]) {
        await patchProduct(created.body.id, body).expect(400);
      }
      expect(await prisma.product.findUniqueOrThrow({ where: { id: created.body.id } })).toMatchObject({
        readyToWearEnabled: true,
        bespokeEnabled: false,
      });
    });

    it('BR-CAT-20: create and update return readyToWear and bespoke; Giá từ 0 is 400 and 1 is accepted [TC-OFFER-001]', async () => {
      const created = await create({ weightGrams: 250, readyToWear: { enabled: true }, bespoke: { enabled: true, priceFrom: 3_500_000 } }).expect(
        201,
      );
      expect(created.body.readyToWear).toEqual({ enabled: true, minPrice: null, maxPrice: null, inStock: null });
      expect(created.body.bespoke).toEqual({ enabled: true, priceFrom: 3_500_000 });
      expect(created.body).not.toHaveProperty('bespokePriceFrom');

      for (const priceFrom of [0, -1, 1.5]) {
        await patchProduct(created.body.id, { bespoke: { priceFrom } }).expect(400);
      }
      const one = await patchProduct(created.body.id, { bespoke: { priceFrom: 1 } }).expect(200);
      expect(one.body.bespoke).toEqual({ enabled: true, priceFrom: 1 });
      const off = await patchProduct(created.body.id, { readyToWear: { enabled: false }, bespoke: { priceFrom: null } }).expect(200);
      expect(off.body.readyToWear.enabled).toBe(false);
      expect(off.body.bespoke).toEqual({ enabled: true, priceFrom: null });
      const row = await prisma.product.findUniqueOrThrow({ where: { id: created.body.id } });
      expect([row.readyToWearEnabled, row.bespokeEnabled, row.bespokePriceFrom]).toEqual([false, true, null]);
    });

    it('BR-CAT-20: a client that sends no offerings still creates a product with ready-to-wear on [TC-OFFER-001]', async () => {
      const created = await create({ weightGrams: 250 }).expect(201);

      expect(created.body.readyToWear.enabled).toBe(true);
      expect(created.body.bespoke).toEqual({ enabled: false, priceFrom: null });
    });

    it('BR-CAT-20: a bespoke-only product returns variants [] in the admin detail [TC-OFFER-001]', async () => {
      const created = await create({ readyToWear: { enabled: false }, bespoke: { enabled: true, priceFrom: 1_000_000 } }).expect(201);

      const detail = await request(server()).get(`/api/v1/admin/products/${created.body.id}`).set(auth(adminToken)).expect(200);

      expect(detail.body.variants).toEqual([]);
      expect(detail.body.readyToWear).toEqual({ enabled: false, minPrice: null, maxPrice: null, inStock: null });
      // Ticket 81 (BR-CAT-25.2): chi tiết Back-office có thêm danh sách Vải.
      expect(detail.body.bespoke).toEqual({ enabled: true, priceFrom: 1_000_000, fabricIds: [] });
      const list = await request(server()).get(`/api/v1/admin/products?limit=100`).set(auth(adminToken)).expect(200);
      expect(list.body.data.find((p: { id: string }) => p.id === created.body.id).bespoke.priceFrom).toBe(1_000_000);
    });

    it('BR-CAT-06: a DRAFT without weight is saved with weightGrams null; a sent weight must still be > 0 [TC-OFFER-002]', async () => {
      const created = await create({}).expect(201);
      expect(created.body.weightGrams).toBeNull();

      await patchProduct(created.body.id, { weightGrams: 0 }).expect(400);
      expect((await patchProduct(created.body.id, { weightGrams: 300 }).expect(200)).body.weightGrams).toBe(300);
      expect((await patchProduct(created.body.id, { weightGrams: null }).expect(200)).body.weightGrams).toBeNull();
      const detail = await request(server()).get(`/api/v1/admin/products/${created.body.id}`).set(auth(adminToken)).expect(200);
      expect(detail.body.weightGrams).toBeNull();
    });

    it('BR-CAT-20: an ACTIVE product with variants returns price range and stock flag in the admin detail [TC-OFFER-001]', async () => {
      const product = await createProduct();
      const cheap = await createVariant(product.id, { price: 100_000 });
      await createVariant(product.id, { price: 250_000 });
      await prisma.inventory.update({ where: { variantId: cheap.id }, data: { quantity: 2 } });

      const detail = await request(server()).get(`/api/v1/admin/products/${product.id}`).set(auth(adminToken)).expect(200);

      expect(detail.body.readyToWear).toEqual({ enabled: true, minPrice: 100_000, maxPrice: 250_000, inStock: true });
    });
  });

  describe('publish rule (BR-CAT-20, BR-CAT-28, BR-CAT-29)', () => {
    const create = (extra: Record<string, unknown>) =>
      request(server())
        .post('/api/v1/admin/products')
        .set(auth(adminToken))
        .send({ name: unique('Rule'), categoryId, gender: 'UNISEX', ...extra });
    const patchProduct = (id: string, body: Record<string, unknown>) =>
      request(server()).patch(`/api/v1/admin/products/${id}`).set(auth(adminToken)).send(body);
    const variantAction = (productId: string, variantId: string, action: 'archive' | 'unarchive') =>
      request(server()).post(`/api/v1/admin/products/${productId}/variants/${variantId}/${action}`).set(auth(adminToken));
    const stored = (id: string) => prisma.product.findUniqueOrThrow({ where: { id } });
    /** Shared images come from the fixture; images of one color have no fixture, so they are written directly. */
    const addImages = async (productId: string, count: number, imageColorId: string | null = null) => {
      if (imageColorId === null) return catalog.productImages(productId, count);
      await prisma.productImage.createMany({
        data: Array.from({ length: count }, (_, i) => ({ productId, colorId: imageColorId, storageKey: imageKey(productId), sortOrder: i })),
      });
    };
    /** A bespoke-only product with a price from, 3 images, no variant and no weight. */
    async function activeBespokeOnly() {
      const created = await create({ readyToWear: { enabled: false }, bespoke: { enabled: true, priceFrom: 3_500_000 } }).expect(201);
      await addImages(created.body.id, 3);
      await catalog.listFabric(created.body.id);
      await setStatus(created.body.id, 'ACTIVE').expect(200);
      return created.body.id as string;
    }

    it('BR-CAT-20: a bespoke-only product with a price from publishes without variants or weight; ready-to-wear alone needs both [TC-OFFER-005]', async () => {
      const id = await activeBespokeOnly();
      expect(await stored(id)).toMatchObject({ status: 'ACTIVE', weightGrams: null });

      const rtw = await create({ weightGrams: 250 }).expect(201);
      await addImages(rtw.body.id, 3);
      await setStatus(rtw.body.id, 'ACTIVE').expect(400);
      await createVariant(rtw.body.id);
      await setStatus(rtw.body.id, 'ACTIVE').expect(200);
    });

    it('BR-CAT-29.1: the same file attached 3 times counts as one image; publishing is 400 [TC-OFFER-007]', async () => {
      const product = await createProduct();
      await createVariant(product.id);
      const storageKey = imageKey(product.id);
      await prisma.productImage.createMany({
        data: Array.from({ length: 3 }, (_, i) => ({ productId: product.id, colorId: null, storageKey, sortOrder: i })),
      });

      await setStatus(product.id, 'ACTIVE').expect(400);

      expect(await stored(product.id)).toMatchObject({ status: 'DRAFT' });
    });

    it('BR-CAT-20.5: a DRAFT with bespoke on but no price from does not publish; the product stays DRAFT [TC-OFFER-005]', async () => {
      const created = await create({ readyToWear: { enabled: false }, bespoke: { enabled: true } }).expect(201);
      await addImages(created.body.id, 3);

      await setStatus(created.body.id, 'ACTIVE').expect(400);

      expect(await stored(created.body.id)).toMatchObject({ status: 'DRAFT', publishedAt: null });
    });

    it('BR-CAT-20.5: turning off the last valid offering, clearing the weight or the price from of an ACTIVE product is 400 and not saved [TC-OFFER-005]', async () => {
      const rtw = await createProduct();
      await publish(rtw.id);
      await patchProduct(rtw.id, { readyToWear: { enabled: false } }).expect(400);
      await patchProduct(rtw.id, { weightGrams: null }).expect(400);
      expect(await stored(rtw.id)).toMatchObject({ status: 'ACTIVE', readyToWearEnabled: true, weightGrams: 250 });

      const bespokeOnly = await activeBespokeOnly();
      await patchProduct(bespokeOnly, { bespoke: { priceFrom: null } }).expect(400);
      await patchProduct(bespokeOnly, { bespoke: { enabled: false } }).expect(400);
      expect(await stored(bespokeOnly)).toMatchObject({ status: 'ACTIVE', bespokeEnabled: true, bespokePriceFrom: 3_500_000n });
    });

    it('BR-CAT-20.5: a second valid offering lets the first one be turned off or cleared [TC-OFFER-005]', async () => {
      const both = await createProduct({ bespoke: { enabled: true, priceFrom: 2_000_000 } });
      await catalog.listFabric(both.id);
      await publish(both.id);

      await patchProduct(both.id, { weightGrams: null }).expect(200);
      await patchProduct(both.id, { bespoke: { priceFrom: null } }).expect(400);
      await patchProduct(both.id, { weightGrams: 250, readyToWear: { enabled: false } }).expect(200);
      await patchProduct(both.id, { bespoke: { enabled: false } }).expect(400);
    });

    it('BR-CAT-20.5: archiving the last active variant is 400 for a ready-to-wear-only ACTIVE product, allowed with another variant or a valid bespoke [TC-OFFER-005]', async () => {
      const product = await createProduct();
      const only = await createVariant(product.id);
      await publish(product.id);

      await variantAction(product.id, only.id, 'archive').expect(400);
      expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: only.id } })).status).toBe('ACTIVE');
      const second = await createVariant(product.id);
      await variantAction(product.id, only.id, 'archive').expect(200);
      await variantAction(product.id, second.id, 'archive').expect(400);
      await variantAction(product.id, only.id, 'unarchive').expect(200);

      const both = await createProduct({ bespoke: { enabled: true, priceFrom: 1_000_000 } });
      await catalog.listFabric(both.id);
      const bothVariant = await createVariant(both.id);
      await publish(both.id);
      await variantAction(both.id, bothVariant.id, 'archive').expect(200);
    });

    it('BR-CAT-20.5: PATCH variant status ARCHIVED on the last active variant of a ready-to-wear-only ACTIVE product is 400 and the variant stays ACTIVE [TC-OFFER-005]', async () => {
      const product = await createProduct();
      const only = await createVariant(product.id);
      await publish(product.id);
      const patchVariant = (variantId: string, body: Record<string, unknown>) =>
        request(server()).patch(`/api/v1/admin/products/${product.id}/variants/${variantId}`).set(auth(adminToken)).send(body);

      await patchVariant(only.id, { status: 'ARCHIVED' }).expect(400);
      await patchVariant(only.id, { price: 123_000, status: 'ARCHIVED' }).expect(400);
      expect(await prisma.productVariant.findUniqueOrThrow({ where: { id: only.id } })).toMatchObject({ status: 'ACTIVE' });
      const second = await createVariant(product.id);
      await patchVariant(only.id, { status: 'ARCHIVED' }).expect(200);
      await patchVariant(second.id, { status: 'ARCHIVED' }).expect(400);
    });

    it('BR-CAT-20.5: archiving the last variant of a DRAFT or ARCHIVED product is allowed; unarchive with no active variant is 400 [TC-OFFER-005]', async () => {
      const draft = await createProduct();
      const draftVariant = await createVariant(draft.id);
      await variantAction(draft.id, draftVariant.id, 'archive').expect(200);

      const product = await createProduct();
      const variant = await createVariant(product.id);
      await publish(product.id);
      await archive(product.id).expect(200);
      await variantAction(product.id, variant.id, 'archive').expect(200);
      await unarchive(product.id).expect(400);
      expect((await stored(product.id)).status).toBe('ARCHIVED');
    });

    it('BR-CAT-28: a DRAFT saves without weight, fit, variants, images or price from; entered values must stay valid [TC-OFFER-006]', async () => {
      const created = await create({ garmentType: 'SHIRT', gender: 'MEN', bespoke: { enabled: true } }).expect(201);
      expect(created.body).toMatchObject({ status: 'DRAFT', weightGrams: null, fit: null, bespoke: { enabled: true, priceFrom: null } });
      await patchProduct(created.body.id, { weightGrams: null, fit: null, bespoke: { priceFrom: null } }).expect(200);

      await patchProduct(created.body.id, { weightGrams: 0 }).expect(400);
      await patchProduct(created.body.id, { bespoke: { priceFrom: 0 } }).expect(400);
      await patchProduct(created.body.id, { fit: 'TIGHT' }).expect(400);
      await create({ weightGrams: -5 }).expect(400);
      expect(await stored(created.body.id)).toMatchObject({ weightGrams: null, fit: null, bespokePriceFrom: null });
    });

    it('BR-CAT-01: turning both offerings off is 400 on create and on update, even for a DRAFT [TC-OFFER-006]', async () => {
      const name = unique('NoOffering');
      await create({ name, readyToWear: { enabled: false }, bespoke: { enabled: false } }).expect(400);
      await create({ name, readyToWear: { enabled: false } }).expect(400);
      expect(await prisma.product.count({ where: { name } })).toBe(0);

      const draft = await create({ readyToWear: { enabled: true }, bespoke: { enabled: true } }).expect(201);
      await patchProduct(draft.body.id, { readyToWear: { enabled: false }, bespoke: { enabled: false } }).expect(400);
      await patchProduct(draft.body.id, { readyToWear: { enabled: false } }).expect(200);
      await patchProduct(draft.body.id, { bespoke: { enabled: false } }).expect(400);
      expect(await stored(draft.body.id)).toMatchObject({ readyToWearEnabled: false, bespokeEnabled: true });
    });

    it.each([0, 1, 2])('BR-CAT-29: publishing with %s images is 400 and the product stays DRAFT [TC-OFFER-007]', async (count) => {
      const product = await createProduct();
      await createVariant(product.id);
      await addImages(product.id, count);

      const res = await setStatus(product.id, 'ACTIVE').expect(400);

      expect(res.body.message).toContain('3 images');
      expect(await stored(product.id)).toMatchObject({ status: 'DRAFT', publishedAt: null });
    });

    it('BR-CAT-29: 3 shared images publish; so do 3 images of one color; zero stock does not block [TC-OFFER-007]', async () => {
      const shared = await createProduct();
      await createVariant(shared.id);
      await addImages(shared.id, 3);
      await setStatus(shared.id, 'ACTIVE').expect(200);

      const perColor = await createProduct();
      await createVariant(perColor.id);
      await addImages(perColor.id, 3, colorId);
      await setStatus(perColor.id, 'ACTIVE').expect(200);

      const zeroStock = await createProduct();
      const variant = await createVariant(zeroStock.id);
      await prisma.inventory.update({ where: { variantId: variant.id }, data: { quantity: 0 } });
      await addImages(zeroStock.id, 3);
      await setStatus(zeroStock.id, 'ACTIVE').expect(200);
    });

    it('BR-CAT-29: 3 images do not publish a product without a valid offering [TC-OFFER-007]', async () => {
      const product = await createProduct();
      await addImages(product.id, 3);

      await setStatus(product.id, 'ACTIVE').expect(400);
    });

    it('BR-CAT-29: an ARCHIVED product with fewer than 3 images cannot be unarchived, and the images count once added [TC-OFFER-007]', async () => {
      const product = await createProduct();
      await createVariant(product.id);
      await prisma.product.update({ where: { id: product.id }, data: { status: 'ARCHIVED' } });
      await addImages(product.id, 2);
      await unarchive(product.id).expect(400);

      // The fixture's first image is the shared primary, so the third one is a plain non-primary row.
      await prisma.productImage.create({ data: { productId: product.id, storageKey: imageKey(product.id), sortOrder: 2 } });
      await unarchive(product.id).expect(200);
    });

    it('BR-CAT-29.3: archive and unarchive keep the images, and they still count [TC-OFFER-008]', async () => {
      const product = await createProduct();
      await publish(product.id);
      const before = (await prisma.productImage.findMany({ where: { productId: product.id }, select: { id: true } })).map((i) => i.id).sort();
      expect(before).toHaveLength(3);

      await archive(product.id).expect(200);
      const archivedImages = (await prisma.productImage.findMany({ where: { productId: product.id }, select: { id: true } })).map((i) => i.id).sort();
      expect(archivedImages).toEqual(before);

      await unarchive(product.id).expect(200);
      const after = (await prisma.productImage.findMany({ where: { productId: product.id }, select: { id: true } })).map((i) => i.id).sort();
      expect(after).toEqual(before);
      expect((await stored(product.id)).status).toBe('ACTIVE');
    });
  });

  describe('images per color', () => {
    const addImage = (productId: string, body: Record<string, unknown>) =>
      request(server()).post(`/api/v1/admin/products/${productId}/images`).set(auth(adminToken)).send(body);

    it('keeps at most one primary image per product color', async () => {
      const product = await createProduct();
      const first = await addImage(product.id, { colorId, storageKey: imageKey(product.id), isPrimary: true }).expect(201);
      const second = await addImage(product.id, { colorId, storageKey: imageKey(product.id), isPrimary: true }).expect(201);

      const res = await request(server()).get(`/api/v1/admin/products/${product.id}`).set(auth(adminToken)).expect(200);
      const primary = res.body.images.filter((i: { isPrimary: boolean }) => i.isPrimary);
      expect(primary.map((i: { id: string }) => i.id)).toEqual([second.body.id]);
      expect(res.body.images.map((i: { id: string }) => i.id)).toContain(first.body.id);
    });

    it('promoting an existing image via PATCH demotes the previous primary', async () => {
      const product = await createProduct();
      const a = await addImage(product.id, { colorId, storageKey: imageKey(product.id), isPrimary: true }).expect(201);
      const b = await addImage(product.id, { colorId, storageKey: imageKey(product.id) }).expect(201);

      await request(server())
        .patch(`/api/v1/admin/products/${product.id}/images/${b.body.id}`)
        .set(auth(adminToken))
        .send({ isPrimary: true })
        .expect(200);

      const images = await prisma.productImage.findMany({ where: { productId: product.id } });
      expect(images.find((i) => i.id === a.body.id)?.isPrimary).toBe(false);
      expect(images.find((i) => i.id === b.body.id)?.isPrimary).toBe(true);
    });

    it('an unknown color is rejected with 400', async () => {
      const product = await createProduct();
      await addImage(product.id, { colorId: MISSING_ID, storageKey: imageKey(product.id) }).expect(400);
    });

    it('STAFF gets 403 on image writes', async () => {
      const product = await createProduct();
      await request(server())
        .post(`/api/v1/admin/products/${product.id}/images`)
        .set(auth(staffToken))
        .send({ colorId, storageKey: imageKey(product.id) })
        .expect(403);
    });
  });

  describe('ADR 0005: every Product and Variant write leaves one audit row (ticket 89)', () => {
    const auditRows = (entityId: string) => prisma.auditLog.findMany({ where: { entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });

    it('TC-AUD-005: Product create, update, archive (twice) and Variant create, price, archive, unarchive each add one row', async () => {
      const admin = await prisma.user.findFirstOrThrow({ where: { email: { endsWith: TEST_EMAIL_DOMAIN }, role: 'ADMIN' } });
      const product = await createProduct();
      await request(server()).patch(`/api/v1/admin/products/${product.id}`).set(auth(adminToken)).send({ description: 'Vải lanh' }).expect(200);
      const variant = await createVariant(product.id);
      await request(server())
        .patch(`/api/v1/admin/products/${product.id}/variants/${variant.id}`)
        .set(auth(adminToken))
        .send({ price: 180000 })
        .expect(200);
      await request(server()).post(`/api/v1/admin/products/${product.id}/variants/${variant.id}/archive`).set(auth(adminToken)).expect(200);
      await request(server()).post(`/api/v1/admin/products/${product.id}/variants/${variant.id}/unarchive`).set(auth(adminToken)).expect(200);
      await archive(product.id).expect(200);
      await archive(product.id).expect(200);

      const productRows = await auditRows(product.id);
      const variantRows = await auditRows(variant.id);
      expect(productRows.map(({ action }) => action)).toEqual(['product.create', 'product.update', 'product.archive', 'product.archive']);
      expect(variantRows.map(({ action }) => action)).toEqual(['variant.create', 'variant.update', 'variant.archive', 'variant.unarchive']);
      for (const row of [...productRows, ...variantRows]) {
        expect(row).toMatchObject({ actorUserId: admin.id, requestId: expect.any(String) });
      }
      expect(productRows[1]).toMatchObject({ before: { description: null }, after: { description: 'Vải lanh' } });
      expect(productRows[3]).toMatchObject({ before: {}, after: {} });
      expect(variantRows[1]).toMatchObject({ before: { price: 150000 }, after: { price: 180000 } });
    });

    it('TC-AUD-006: a rejected Product or Variant write (400, 403, 409) adds no row', async () => {
      const product = await createProduct();
      const variant = await createVariant(product.id);
      const count = () => prisma.auditLog.count({ where: { entityId: { in: [product.id, variant.id] } } });
      const before = await count();

      await unarchive(product.id).expect(400);
      await request(server()).patch(`/api/v1/admin/products/${product.id}`).set(auth(staffToken)).send({ description: 'x' }).expect(403);
      await request(server())
        .post(`/api/v1/admin/products/${product.id}/variants`)
        .set(auth(adminToken))
        .send(await variantBody({ sku: variant.sku }))
        .expect(409);

      expect(await count()).toBe(before);
    });
  });
});
