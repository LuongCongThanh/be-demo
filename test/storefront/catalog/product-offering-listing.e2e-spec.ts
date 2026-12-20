import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2SLIST';
const EMAIL_DOMAIN = '@storefront-offering-listing.e2e-test.local';
const DAY = 24 * 60 * 60 * 1000;

interface ListItem {
  id: string;
  minPrice: number;
  maxPrice: number;
  minRegularPrice: number;
  maxDiscountPercent: number;
  readyToWear: { enabled: boolean; minPrice: number | null; maxPrice: number | null; inStock: boolean | null };
  bespoke: { enabled: boolean; priceFrom: number | null };
}

interface ReadyToWearOptions {
  stock?: number;
  sizeId?: string;
  colorId?: string;
  /** Bật thêm May đo hợp lệ (Giá từ + một Vải đang hiện). */
  bespokePriceFrom?: number;
}

describe('Storefront — list with ready-to-wear, bespoke and suits (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let adminId: string;
  let adminToken: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    adminId = admin.id;
    adminToken = admin.token;
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
  });

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const admin = (method: 'post' | 'patch', path: string) =>
    request(server())[method](`/api/v1/admin/products/${path}`).set('Authorization', `Bearer ${adminToken}`);

  /** Mỗi test có một từ khoá riêng trong tên Sản phẩm, nên `?q=` chỉ trả dữ liệu của test đó. */
  const token = () => `${CODE_PREFIX}${randomUUID().slice(0, 8)}`;
  const rename = (id: string, tag: string, label: string) => prisma.product.update({ where: { id }, data: { name: `${tag} ${label}` } });

  async function list(tag: string, query = ''): Promise<ListItem[]> {
    const res = await request(server()).get(`/api/v1/products?q=${tag}&limit=100${query}`).expect(200);
    return res.body.data as ListItem[];
  }

  const ids = (items: ListItem[]) => items.map(({ id }) => id);

  async function publish(productId: string) {
    await catalog.productImages(productId);
    await admin('patch', productId).send({ status: 'ACTIVE' }).expect(200);
  }

  /** Sản phẩm `ACTIVE` chỉ May đo: Giá từ, một Vải đang hiện, 3 ảnh. */
  async function bespokeOnly(tag: string, label: string, priceFrom: number) {
    const productId = await catalog.draftProduct();
    await admin('patch', productId)
      .send({ readyToWear: { enabled: false }, bespoke: { enabled: true, priceFrom } })
      .expect(200);
    await catalog.listFabric(productId);
    await publish(productId);
    await rename(productId, tag, label);
    return productId;
  }

  /** Sản phẩm `ACTIVE` có Hàng có sẵn: một Biến thể giá `price`. */
  async function readyToWear(tag: string, label: string, price: number, options: ReadyToWearOptions = {}) {
    const productId = await catalog.draftProduct();
    if (options.bespokePriceFrom !== undefined) {
      await admin('patch', productId)
        .send({ bespoke: { enabled: true, priceFrom: options.bespokePriceFrom } })
        .expect(200);
      await catalog.listFabric(productId);
    }
    const variantId = await catalog.variant(productId, { price, stock: options.stock, sizeId: options.sizeId, colorId: options.colorId });
    await publish(productId);
    await rename(productId, tag, label);
    return { productId, variantId };
  }

  async function salePrice(variantId: string, price: number) {
    const now = Date.now();
    await prisma.salePrice.create({
      data: { variantId, price, startsAt: new Date(now - DAY), endsAt: new Date(now + DAY), createdById: adminId },
    });
  }

  async function codeOf(model: 'size' | 'color', id: string): Promise<string> {
    const row = model === 'size' ? await prisma.size.findUniqueOrThrow({ where: { id } }) : await prisma.color.findUniqueOrThrow({ where: { id } });
    return row.code;
  }

  describe('bespoke-only products (BR-CAT-27)', () => {
    it('BR-CAT-27: a bespoke-only product is listed and found by search at its price from [TC-LIST-001]', async () => {
      const tag = token();
      const bespoke = await bespokeOnly(tag, 'Vest may do', 4_500_000);
      const draft = await catalog.draftProduct();
      await admin('patch', draft)
        .send({ readyToWear: { enabled: false }, bespoke: { enabled: true, priceFrom: 1_000_000 } })
        .expect(200);
      await rename(draft, tag, 'Vest nhap');

      const items = await list(tag);
      expect(ids(items)).toEqual([bespoke]);
      expect(items[0]).toMatchObject({
        minPrice: 4_500_000,
        maxPrice: 4_500_000,
        minRegularPrice: 4_500_000,
        maxDiscountPercent: 0,
        readyToWear: { enabled: false, minPrice: null, maxPrice: null, inStock: null },
        bespoke: { enabled: true, priceFrom: 4_500_000 },
      });
      expect(ids(await list(`${tag}%20vest%20MAY%20DO`))).toEqual([bespoke]);
    });

    it('BR-CAT-27: a size or color filter drops bespoke-only products and ready-to-wear turned off [TC-LIST-002]', async () => {
      const tag = token();
      const sizeId = await catalog.size();
      const colorId = await catalog.color();
      const [sizeCode, colorCode] = [await codeOf('size', sizeId), await codeOf('color', colorId)];
      const stocked = await readyToWear(tag, 'Ao co san', 300_000, { sizeId, colorId });
      await bespokeOnly(tag, 'Ao may do', 2_000_000);
      const turnedOff = await readyToWear(tag, 'Ao tat hang co san', 300_000, { sizeId, colorId, bespokePriceFrom: 2_500_000 });
      await admin('patch', turnedOff.productId)
        .send({ readyToWear: { enabled: false } })
        .expect(200);

      expect(ids(await list(tag))).toHaveLength(3);
      expect(ids(await list(tag, `&size=${sizeCode}`))).toEqual([stocked.productId]);
      expect(ids(await list(tag, `&color=${colorCode}`))).toEqual([stocked.productId]);
    });

    it('BR-CAT-27: price filters and sorts use the price from for bespoke-only and the effective price otherwise [TC-LIST-003]', async () => {
      const tag = token();
      const onSale = await readyToWear(tag, 'A khuyen mai', 500_000);
      await salePrice(onSale.variantId, 300_000);
      const noVariant = await readyToWear(tag, 'B het bien the', 800_000, { bespokePriceFrom: 350_000 });
      await admin('post', `${noVariant.productId}/variants/${noVariant.variantId}/archive`).expect(200);
      const bespoke = await bespokeOnly(tag, 'C may do', 400_000);
      const both = await readyToWear(tag, 'D ca hai', 600_000, { bespokePriceFrom: 200_000 });

      const ascending = [onSale.productId, noVariant.productId, bespoke, both.productId];
      expect(ids(await list(tag, '&sort=price_asc'))).toEqual(ascending);
      expect(ids(await list(tag, '&sort=price_desc'))).toEqual([...ascending].reverse());
      expect(ids(await list(tag, '&sort=price_asc&minPrice=350000&maxPrice=400000'))).toEqual([noVariant.productId, bespoke]);
      expect(ids(await list(tag, '&sort=price_asc&minPrice=350001&maxPrice=399999'))).toEqual([]);
      expect(ids(await list(tag, '&onSale=true'))).toEqual([onSale.productId]);
      const byId = new Map((await list(tag)).map((item) => [item.id, item]));
      expect(byId.get(onSale.productId)).toMatchObject({ minPrice: 300_000, minRegularPrice: 500_000, maxDiscountPercent: 40 });
      // Q4: bật Hàng có sẵn nhưng hết Biến thể ACTIVE → khối Hàng có sẵn như chi tiết: không giá, hết hàng.
      expect(byId.get(noVariant.productId)).toMatchObject({
        minPrice: 350_000,
        maxPrice: 350_000,
        readyToWear: { enabled: true, minPrice: null, maxPrice: null, inStock: false },
      });
      expect(byId.get(both.productId)).toMatchObject({ minPrice: 600_000, bespoke: { priceFrom: 200_000 } });
    });
  });

  describe('ready-to-wear block of a list item', () => {
    it('BR-CAT-08: a list item has the effective price range and stock like the detail; ready-to-wear off gives null [TC-LIST-004]', async () => {
      const tag = token();
      const ranged = await readyToWear(tag, 'Ao hai gia', 500_000, { stock: 0 });
      const cheaper = await catalog.variant(ranged.productId, { price: 250_000, stock: 0 });
      await salePrice(ranged.variantId, 400_000);
      const stocked = await readyToWear(tag, 'Ao con hang', 300_000, { stock: 3 });
      const bespoke = await bespokeOnly(tag, 'Ao may do', 2_000_000);

      const byId = new Map((await list(tag)).map((item) => [item.id, item]));
      expect(byId.get(ranged.productId)?.readyToWear).toEqual({ enabled: true, minPrice: 250_000, maxPrice: 400_000, inStock: false });
      expect(byId.get(stocked.productId)?.readyToWear).toEqual({ enabled: true, minPrice: 300_000, maxPrice: 300_000, inStock: true });
      expect(byId.get(bespoke)?.readyToWear).toEqual({ enabled: false, minPrice: null, maxPrice: null, inStock: null });

      await prisma.inventory.update({ where: { variantId: cheaper }, data: { quantity: 1 } });
      expect((await list(`${tag}%20ao%20hai%20gia`))[0].readyToWear.inStock).toBe(true);
    });
  });

  describe('suits (BR-CAT-26.4)', () => {
    /** Áo vest 3,0 tr, Quần âu 1,2 tr; `tag` vào tên cả hai món. */
    async function components(tag: string) {
      const jacket = await catalog.garment('JACKET', { variant: { price: 3_000_000, stock: 2 } });
      const trousers = await catalog.garment('TROUSERS', { variant: { price: 1_200_000, stock: 0 } });
      await rename(jacket.productId, tag, 'Ao vest');
      await rename(trousers.productId, tag, 'Quan au');
      return { jacket, trousers };
    }

    it('BR-CAT-26.4: a valid suit is listed and searchable at the sum of its components [TC-LIST-005]', async () => {
      const tag = token();
      const { jacket, trousers } = await components(tag);
      const suitId = await catalog.suit();
      await catalog.linkSuit(suitId, [jacket.productId, trousers.productId]).expect(200);
      await publish(suitId);
      await rename(suitId, tag, 'Bo vest');

      const suit = (await list(tag)).find(({ id }) => id === suitId);
      expect(suit).toMatchObject({ minPrice: 4_200_000, maxPrice: 4_200_000, minRegularPrice: 4_200_000, maxDiscountPercent: 0 });
      // Quần âu hết tồn: Bộ vest chỉ còn hàng khi mọi món còn (ticket 83 Q3).
      expect(suit?.readyToWear).toEqual({ enabled: true, minPrice: 4_200_000, maxPrice: 4_200_000, inStock: false });
      expect(ids(await list(`${tag}%20bo%20vest`))).toEqual([suitId]);

      await salePrice(jacket.variantId as string, 2_400_000);
      expect(ids(await list(tag, '&onSale=true')).sort()).toEqual([jacket.productId, suitId].sort());
      expect((await list(`${tag}%20bo%20vest`))[0]).toMatchObject({ minPrice: 3_600_000, minRegularPrice: 4_200_000, maxDiscountPercent: 20 });

      const jacketSize = await prisma.productVariant.findUniqueOrThrow({ where: { id: jacket.variantId as string }, include: { size: true } });
      expect(ids(await list(tag, `&size=${jacketSize.size?.code ?? ''}`))).toEqual([jacket.productId]);
    });

    it('BR-CAT-26.4: a suit without valid ready-to-wear but with valid bespoke is listed at its price from [TC-LIST-005]', async () => {
      const tag = token();
      const { jacket } = await components(tag);
      const suitId = await catalog.suit({ bespokePriceFrom: 7_000_000 });
      await catalog.linkSuit(suitId, [jacket.productId]).expect(200);
      await catalog.listFabric(suitId);
      await publish(suitId);
      await rename(suitId, tag, 'Bo vest may do');

      expect((await list(`${tag}%20bo%20vest`))[0]).toMatchObject({
        id: suitId,
        minPrice: 7_000_000,
        maxPrice: 7_000_000,
        maxDiscountPercent: 0,
        readyToWear: { enabled: true, minPrice: null, maxPrice: null, inStock: false },
        bespoke: { enabled: true, priceFrom: 7_000_000 },
      });
    });
  });
});
