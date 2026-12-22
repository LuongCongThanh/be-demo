import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestUser } from '../../support/create-test-user.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from '../../support/client-surface.js';
import { createTestApp } from '../../support/create-test-app.js';

// Prefix cố định cho mọi product/category tạo trong file này — dùng để
// cleanup ở afterAll (startsWith), tránh dữ liệu test cộng dồn qua các lần chạy.
const TEST_NAME_PREFIX = 'ProductsStorefrontE2E';
const TEST_EMAIL_DOMAIN = '@products-storefront.e2e-test.local';
const CODE_PREFIX = 'E2PS';
const VALID_PASSWORD = 'Abcde@123456789';
const MISSING_ID = '00000000-0000-0000-0000-000000000000';

describe('Products — Storefront (e2e)', () => {
  let app: INestApplication;

  let prisma: PrismaService;

  let passwordService: PasswordService;

  let adminToken: string;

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
    const where = { product: { name: { startsWith: TEST_NAME_PREFIX } } };
    await prisma.inventory.deleteMany({ where: { variant: where } });
    await prisma.productVariant.deleteMany({ where });
    await prisma.product.deleteMany({ where: { name: { startsWith: TEST_NAME_PREFIX } } });
    await prisma.size.deleteMany({ where: { code: { startsWith: CODE_PREFIX } } });
    // Vải của `catalog.listFabric` (cùng tiền tố) giữ FK tới màu; danh sách Vải đã xoá theo Sản phẩm.
    await prisma.fabric.deleteMany({ where: { code: { startsWith: CODE_PREFIX } } });
    await prisma.color.deleteMany({ where: { code: { startsWith: CODE_PREFIX } } });
    await prisma.category.deleteMany({ where: { name: { startsWith: TEST_NAME_PREFIX } } });
    await prisma.styleOption.deleteMany({ where: { name: { startsWith: TEST_NAME_PREFIX } } });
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
    return res.body as { id: string; status: string; publishedAt: string | null };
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

  /** BR-CAT-29: tops the product up to 3 images (shared), the minimum to go ACTIVE. */
  async function addImages(productId: string) {
    const missing = 3 - (await prisma.productImage.count({ where: { productId } }));
    if (missing > 0) await catalog.productImages(productId, missing);
  }

  /** Needs a valid offering already (an ACTIVE variant, or bespoke with a price from) and adds the 3 images. */
  async function publish(id: string) {
    await addImages(id);
    await setStatus(id, 'ACTIVE').expect(200);
  }

  /**
   * ACTIVE with 3 images and no variant yet: the test adds its own variants afterwards, so the status is written
   * directly (the publish rule itself is covered by the admin spec).
   */
  async function publishedProduct() {
    const product = await createProduct();
    await addImages(product.id);
    await prisma.product.update({ where: { id: product.id }, data: { status: 'ACTIVE', publishedAt: new Date() } });
    return product;
  }

  describe('garment type and fit (BR-CAT-22)', () => {
    it('BR-CAT-22: the public product response has garmentType and fit [TC-GARMENT-006]', async () => {
      const product = await createProduct({ gender: 'MEN', garmentType: 'SHIRT', fit: 'SLIM' });
      await createVariant(product.id);
      await publish(product.id);

      const res = await request(server()).get(`/api/v1/products/${product.id}`).expect(200);
      expect(res.body).toMatchObject({ garmentType: 'SHIRT', fit: 'SLIM' });
      const list = await request(server()).get(`/api/v1/products?categoryId=${categoryId}&limit=100`).expect(200);
      expect(list.body.data.find((p: { id: string }) => p.id === product.id)).toMatchObject({ garmentType: 'SHIRT', fit: 'SLIM' });
      const bySlug = await request(server())
        .get(`/api/v1/products/slug/${res.body.slug as string}`)
        .expect(200);
      expect(bySlug.body).toMatchObject({ id: product.id, garmentType: 'SHIRT', fit: 'SLIM' });
      const plain = await publishedProduct();
      const other = await request(server()).get(`/api/v1/products/${plain.id}`).expect(200);
      expect(other.body).toMatchObject({ garmentType: null, fit: null });
    });
  });

  describe('offerings (ADR 0019)', () => {
    async function activeWithVariants(extra: Record<string, unknown>, stocks: number[]) {
      const product = await createProduct(extra);
      for (const quantity of stocks) {
        const variant = await createVariant(product.id);
        await prisma.inventory.update({ where: { variantId: variant.id }, data: { quantity } });
      }
      await publish(product.id);
      return product;
    }
    const detail = (id: string) => request(server()).get(`/api/v1/products/${id}`).expect(200);

    it('BR-CAT-08: the public detail has inStock true with stock, false when every ACTIVE variant is out [TC-OFFER-004]', async () => {
      const stocked = await activeWithVariants({}, [0, 4]);
      const sold = await activeWithVariants({}, [0, 0]);

      expect((await detail(stocked.id)).body.readyToWear).toEqual({ enabled: true, minPrice: 150000, maxPrice: 150000, inStock: true });
      expect((await detail(sold.id)).body.readyToWear.inStock).toBe(false);
    });

    it('BR-CAT-08: an archived variant with stock does not count as in stock [TC-OFFER-004]', async () => {
      const product = await activeWithVariants({}, [0]);
      const extra = await createVariant(product.id);
      await prisma.inventory.update({ where: { variantId: extra.id }, data: { quantity: 9 } });
      await request(server()).post(`/api/v1/admin/products/${product.id}/variants/${extra.id}/archive`).set(auth(adminToken)).expect(200);

      expect((await detail(product.id)).body.readyToWear.inStock).toBe(false);
    });

    it('BR-CAT-08: a bespoke-only product has no stock label and returns variants []; ready-to-wear off hides prices [TC-OFFER-004]', async () => {
      const product = await createProduct({
        weightGrams: undefined,
        readyToWear: { enabled: false },
        bespoke: { enabled: true, priceFrom: 2_000_000 },
      });
      await catalog.listFabric(product.id);
      await publish(product.id);

      const res = await detail(product.id);

      expect(res.body.readyToWear).toEqual({ enabled: false, minPrice: null, maxPrice: null, inStock: null });
      // Ticket 81 (US-104 AC4): không Loại trang phục thì tuỳ chọn May đo chỉ có Vải (Q13).
      expect(res.body.bespoke).toMatchObject({ enabled: true, priceFrom: 2_000_000, options: { fits: null, lapelStyles: null, collarStyles: null } });
      expect(res.body.bespoke.options.fabrics).toHaveLength(1);
      expect(res.body.variants).toEqual([]);
      const bySlug = await request(server())
        .get(`/api/v1/products/slug/${res.body.slug as string}`)
        .expect(200);
      expect(bySlug.body.bespoke.enabled).toBe(true);
    });
  });

  describe('bespoke options (BR-CAT-25.1, US-104 AC4)', () => {
    const styles: Record<string, string> = {};

    beforeAll(async () => {
      const style = async (kind: 'LAPEL' | 'COLLAR', isHidden = false) =>
        (await prisma.styleOption.create({ data: { kind, name: `${TEST_NAME_PREFIX} ${kind} ${seq++}`, isHidden } })).id;
      styles.lapel = await style('LAPEL');
      styles.hiddenLapel = await style('LAPEL', true);
      styles.collar = await style('COLLAR');
    });

    /** Sản phẩm `ACTIVE` chỉ May đo, Giới tính Nam, có một Vải hiện và một Vải ẩn trong danh sách. */
    async function bespokeProduct(garmentType: string) {
      const product = await createProduct({
        weightGrams: undefined,
        gender: 'MEN',
        garmentType,
        readyToWear: { enabled: false },
        bespoke: { enabled: true, priceFrom: 5_000_000 },
      });
      const visible = await catalog.listFabric(product.id);
      const hidden = await catalog.listFabric(product.id);
      await prisma.fabric.update({ where: { id: hidden }, data: { isHidden: true } });
      await publish(product.id);
      return { id: product.id, visible, hidden };
    }

    const ids = (items: { id: string }[] | null) => (items ?? []).map((item) => item.id);
    const detail = (id: string) => request(server()).get(`/api/v1/products/${id}`).expect(200);

    it.each(['JACKET', 'SUIT'])(
      'BR-CAT-25.1: a bespoke %s offers visible fabrics, the three fits and visible lapel styles [TC-FAB-009]',
      async (garmentType) => {
        const product = await bespokeProduct(garmentType);
        const { options } = (await detail(product.id)).body.bespoke;

        expect(ids(options.fabrics)).toEqual([product.visible]);
        expect(options.fits).toEqual(['SLIM', 'REGULAR', 'LOOSE']);
        expect(ids(options.lapelStyles)).toContain(styles.lapel);
        expect(ids(options.lapelStyles)).not.toContain(styles.hiddenLapel);
        expect(ids(options.lapelStyles)).not.toContain(styles.collar);
        expect(options.collarStyles).toBeNull();
        for (const fabric of options.fabrics) {
          expect(Object.keys(fabric)).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(meters|stock|quantity|stockMeters)$/)]));
        }
      },
    );

    it('BR-CAT-25.1: a bespoke shirt offers collar styles, not lapel styles [TC-FAB-009]', async () => {
      const product = await bespokeProduct('SHIRT');
      const { options } = (await detail(product.id)).body.bespoke;
      expect(ids(options.collarStyles)).toContain(styles.collar);
      expect(options.lapelStyles).toBeNull();
    });

    it.each(['TROUSERS', 'WAISTCOAT'])('BR-CAT-25.1: bespoke %s offers fabrics and fits only [TC-FAB-009]', async (garmentType) => {
      const product = await bespokeProduct(garmentType);
      const { options } = (await detail(product.id)).body.bespoke;
      expect(options).toMatchObject({ fits: ['SLIM', 'REGULAR', 'LOOSE'], lapelStyles: null, collarStyles: null });
      expect(ids(options.fabrics)).toEqual([product.visible]);
    });

    it('BR-CAT-25.1: a ready-to-wear-only product returns bespoke options null [TC-FAB-009]', async () => {
      const product = await createProduct();
      await createVariant(product.id);
      await publish(product.id);
      expect((await detail(product.id)).body.bespoke).toEqual({ enabled: false, priceFrom: null, options: null });
    });
  });

  describe('storefront visibility', () => {
    it('only ACTIVE products appear in the list and detail', async () => {
      const draft = await createProduct();
      const archived = await createProduct();
      await archive(archived.id).expect(200);
      const active = await publishedProduct();
      // Danh sách storefront chỉ hiện Sản phẩm còn ít nhất một Biến thể ACTIVE.
      await createVariant(active.id);

      const list = await request(server()).get(`/api/v1/products?categoryId=${categoryId}&limit=100`).expect(200);
      const ids = list.body.data.map((p: { id: string }) => p.id);
      expect(ids).toContain(active.id);
      expect(ids).not.toContain(draft.id);
      expect(ids).not.toContain(archived.id);

      await request(server()).get(`/api/v1/products/${active.id}`).expect(200);
      await request(server()).get(`/api/v1/products/${draft.id}`).expect(404);
      await request(server()).get(`/api/v1/products/${archived.id}`).expect(404);
      await request(server()).get(`/api/v1/products/${draft.id}/variants`).expect(404);
    });

    it('GET /products/slug/:slug returns an ACTIVE product; a draft slug is 404', async () => {
      const active = await publishedProduct();
      await createVariant(active.id);
      const draft = (await createProduct()) as { id: string; slug?: string };
      const { slug } = (await request(server()).get(`/api/v1/products/${active.id}`).expect(200)).body as {
        slug: string;
      };

      const res = await request(server()).get(`/api/v1/products/slug/${slug}`).expect(200);

      expect(res.body).toMatchObject({ id: active.id, slug });
      await request(server())
        .get(`/api/v1/products/slug/${String(draft.slug)}`)
        .expect(404);
    });

    it('GET /products/:id/variants/:variantId returns an ACTIVE Variant of an ACTIVE product', async () => {
      const product = await publishedProduct();
      const variant = await createVariant(product.id);

      const res = await request(server()).get(`/api/v1/products/${product.id}/variants/${variant.id}`).expect(200);

      expect(res.body).toMatchObject({ id: variant.id, sku: variant.sku });
    });

    it('rejects a status filter on the storefront list', async () => {
      await request(server()).get('/api/v1/products?status=DRAFT').expect(400);
    });

    it('archived variants are omitted from storefront detail and variant routes', async () => {
      const product = await publishedProduct();
      const kept = await createVariant(product.id);
      const hidden = await createVariant(product.id);
      await request(server()).post(`/api/v1/admin/products/${product.id}/variants/${hidden.id}/archive`).set(auth(adminToken)).expect(200);

      const detail = await request(server()).get(`/api/v1/products/${product.id}`).expect(200);
      const variantIds = detail.body.variants.map((v: { id: string }) => v.id);
      expect(variantIds).toEqual([kept.id]);

      const list = await request(server()).get(`/api/v1/products/${product.id}/variants`).expect(200);
      expect(list.body.data.map((v: { id: string }) => v.id)).toEqual([kept.id]);
      await request(server()).get(`/api/v1/products/${product.id}/variants/${hidden.id}`).expect(404);
    });
  });

  describe('storefront detail and filters', () => {
    it('detail shows each variant size/color names and images per color', async () => {
      const product = await publishedProduct();
      await createVariant(product.id);
      const key = imageKey(product.id);
      await request(server())
        .post(`/api/v1/admin/products/${product.id}/images`)
        .set(auth(adminToken))
        .send({ colorId, storageKey: key, isPrimary: true })
        .expect(201);

      const res = await request(server()).get(`/api/v1/products/${product.id}`).expect(200);
      expect(res.body.variants[0]).toMatchObject({
        size: { code: expect.any(String), name: expect.any(String) },
        color: { code: expect.any(String), name: expect.any(String), hex: '#112233' },
      });
      // 3 ảnh chung nền để đủ ảnh đăng bán (BR-CAT-29) cộng 1 ảnh của màu; nhóm ảnh của màu vẫn đúng một ảnh.
      expect(res.body.images).toHaveLength(4);
      expect((res.body.images as { colorId: string | null }[]).filter((i) => i.colorId === null)).toHaveLength(3);
      expect((res.body.images as { colorId: string | null }[]).filter((i) => i.colorId === colorId)).toEqual([
        expect.objectContaining({ colorId, storageKey: key, isPrimary: true }),
      ]);
    });

    it('filters by size and color codes; a product matches when one ACTIVE variant satisfies both', async () => {
      const sizeA = await createOption('size');
      const sizeB = await createOption('size');
      const red = await createOption('color');
      const blue = await createOption('color');

      const redA = await publishedProduct();
      await createVariant(redA.id, { sizeId: sizeA.id, colorId: red.id });
      const blueB = await publishedProduct();
      await createVariant(blueB.id, { sizeId: sizeB.id, colorId: blue.id });
      // Có size A và màu xanh nhưng ở hai biến thể khác nhau → không khớp A + xanh.
      const split = await publishedProduct();
      await createVariant(split.id, { sizeId: sizeA.id, colorId: red.id });
      await createVariant(split.id, { sizeId: sizeB.id, colorId: blue.id });
      // Biến thể đã archive không được tính.
      const archivedVariant = await publishedProduct();
      const v = await createVariant(archivedVariant.id, { sizeId: sizeA.id, colorId: blue.id });
      await createVariant(archivedVariant.id); // BR-CAT-20.5: the ACTIVE product keeps an active Variant that matches no filter below
      await request(server()).post(`/api/v1/admin/products/${archivedVariant.id}/variants/${v.id}/archive`).set(auth(adminToken)).expect(200);

      const ids = async (query: string) => {
        const res = await request(server()).get(`/api/v1/products?categoryId=${categoryId}&limit=100&${query}`).expect(200);
        return res.body.data.map((p: { id: string }) => p.id).sort();
      };

      expect(await ids(`size=${sizeA.code}`)).toEqual([redA.id, split.id].sort());
      expect(await ids(`size=${sizeA.code}&color=${blue.code}`)).toEqual([]);
      expect(await ids(`color=${blue.code}`)).toEqual([blueB.id, split.id].sort());
      expect(await ids(`size=${sizeA.code}&size=${sizeB.code}&color=${red.code}`)).toEqual([redA.id, split.id].sort());
    });

    it('a hidden size or color code is ignored by the storefront filter', async () => {
      const hiddenSize = await createOption('size');
      const hiddenColor = await createOption('color');
      const product = await publishedProduct();
      await createVariant(product.id, { sizeId: hiddenSize.id, colorId: hiddenColor.id });
      await prisma.size.update({ where: { id: hiddenSize.id }, data: { isHidden: true } });
      await prisma.color.update({ where: { id: hiddenColor.id }, data: { isHidden: true } });

      for (const query of [`size=${hiddenSize.code}`, `color=${hiddenColor.code}`]) {
        const res = await request(server()).get(`/api/v1/products?categoryId=${categoryId}&${query}`).expect(200);
        expect(res.body.data).toEqual([]);
      }
    });

    it('public option lists only contain visible sizes and colors', async () => {
      const visible = await createOption('color');
      const hidden = await createOption('color', { isHidden: true });
      const res = await request(server()).get('/api/v1/colors').expect(200);
      const codes = res.body.map((c: { code: string }) => c.code);
      expect(codes).toContain(visible.code);
      expect(codes).not.toContain(hidden.code);
    });
  });

  it('category filters include visible descendants, reject hidden ancestors, and leave global search independent', async () => {
    const root = await prisma.category.create({
      data: { name: unique('Root'), slug: `e2e-root-${Date.now()}-${seq++}` },
    });
    const visible = await prisma.category.create({
      data: { name: unique('Visible'), slug: `e2e-visible-${Date.now()}-${seq++}`, parentId: root.id },
    });
    const hidden = await prisma.category.create({
      data: { name: unique('Hidden'), slug: `e2e-hidden-${Date.now()}-${seq++}`, parentId: root.id, isVisible: false },
    });
    const grandchild = await prisma.category.create({
      data: { name: unique('Grandchild'), slug: `e2e-grandchild-${Date.now()}-${seq++}`, parentId: hidden.id },
    });
    const shown = await createProduct({ categoryId: visible.id });
    const elsewhere = await createProduct({ categoryId: grandchild.id });
    for (const p of [shown, elsewhere]) {
      await createVariant(p.id);
      await publish(p.id);
    }
    const list = await request(server()).get(`/api/v1/products?categoryId=${root.id}`).expect(200);
    expect(list.body.data.map((p: { id: string }) => p.id)).toEqual([shown.id]);
    await request(server()).get(`/api/v1/products?categoryId=${grandchild.id}`).expect(404);
    await request(server()).get(`/api/v1/products?categoryId=${MISSING_ID}`).expect(404);
    const name = await prisma.product.findUniqueOrThrow({ where: { id: elsewhere.id } });
    const global = await request(server()).get('/api/v1/products').query({ q: name.name }).expect(200);
    expect(global.body.data.map((p: { id: string }) => p.id)).toContain(elsewhere.id);
    await prisma.category.update({ where: { id: root.id }, data: { isVisible: false } });
    await request(server()).get(`/api/v1/products?categoryId=${visible.id}`).expect(404);
  });
});
