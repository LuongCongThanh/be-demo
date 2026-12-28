import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2SSUIT';
const EMAIL_DOMAIN = '@storefront-suits.e2e-test.local';
const PHONE = '09990083001';
const IDEMPOTENCY_PREFIX = 'suit-cod-e2e-';

describe('Storefront — suit detail, cart and COD (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let adminId: string;
  let adminToken: string;
  let customerToken: string;
  const quoteIds: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    adminId = admin.id;
    adminToken = admin.token;
    customerToken = (await accounts.create('CUSTOMER')).token;
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
  });

  afterAll(async () => {
    const orderIds = (await prisma.order.findMany({ where: { quoteId: { in: quoteIds } }, select: { id: true } })).map(({ id }) => id);
    await prisma.inventoryMovement.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.awaitingDispatchItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.codCollection.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderFlag.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { scope: 'checkout.place-order', key: { startsWith: IDEMPOTENCY_PREFIX } } });
    await prisma.checkoutQuote.deleteMany({ where: { id: { in: quoteIds } } });
    const carts = { user: { email: { endsWith: EMAIL_DOMAIN } } };
    await prisma.cartItem.deleteMany({ where: { cart: carts } });
    await prisma.cart.deleteMany({ where: carts });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const admin = (path: string) => request(server()).post(`/api/v1/admin/products/${path}`).set('Authorization', `Bearer ${adminToken}`);

  /** Bộ vest `ACTIVE` chỉ Hàng có sẵn: Áo vest 3,0 tr (tồn 2), Quần âu 1,2 tr (tồn 0), Gile 0,8 tr. */
  async function activeSuit() {
    const jacket = await catalog.garment('JACKET', { variant: { price: 3_000_000, stock: 2 } });
    const trousers = await catalog.garment('TROUSERS', { variant: { price: 1_200_000, stock: 0 } });
    const waistcoat = await catalog.garment('WAISTCOAT', { variant: { price: 800_000, stock: 4 } });
    const suitId = await catalog.suit();
    await catalog.linkSuit(suitId, [jacket.productId, trousers.productId, waistcoat.productId]).expect(200);
    await catalog.productImages(suitId, 3);
    await request(server())
      .patch(`/api/v1/admin/products/${suitId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);
    return { suitId, jacket, trousers, waistcoat };
  }

  describe('detail (US-104 AC5)', () => {
    it('lists each component with its ACTIVE variants, effective price and stock; the suit price is the sum [TC-SUIT-007]', async () => {
      const { suitId, jacket, trousers, waistcoat } = await activeSuit();
      const now = Date.now();
      await prisma.salePrice.create({
        data: {
          variantId: jacket.variantId!,
          price: 2_500_000n,
          startsAt: new Date(now - 60_000),
          endsAt: new Date(now + 3_600_000),
          createdById: adminId,
        },
      });

      const res = await request(server()).get(`/api/v1/products/${suitId}`).expect(200);

      expect(res.body.variants).toEqual([]);
      expect(res.body.suitComponents.map((c: { garmentType: string; id: string }) => [c.garmentType, c.id])).toEqual([
        ['JACKET', jacket.productId],
        ['TROUSERS', trousers.productId],
        ['WAISTCOAT', waistcoat.productId],
      ]);
      const [jacketBlock, trousersBlock] = res.body.suitComponents;
      expect(jacketBlock.variants).toEqual([
        expect.objectContaining({ id: jacket.variantId, price: 3_000_000, effectivePrice: 2_500_000, inStock: true, salePrice: expect.any(Object) }),
      ]);
      expect(trousersBlock.variants).toEqual([expect.objectContaining({ id: trousers.variantId, effectivePrice: 1_200_000, inStock: false })]);
      expect(trousersBlock.readyToWear).toEqual({ enabled: true, minPrice: 1_200_000, maxPrice: 1_200_000, inStock: false });
      expect(res.body.readyToWear).toEqual({ enabled: true, minPrice: 4_500_000, maxPrice: 4_500_000, inStock: false });
      await prisma.salePrice.deleteMany({ where: { variantId: jacket.variantId! } });
    });

    it('Q4: an archived waistcoat is left out; Q8: an invalid ready-to-wear gives no components [TC-SUIT-007]', async () => {
      const { suitId, jacket, waistcoat } = await activeSuit();
      await admin(`${waistcoat.productId}/archive`).expect(200);
      const without = await request(server()).get(`/api/v1/products/${suitId}`).expect(200);
      expect(without.body.suitComponents.map((c: { garmentType: string }) => c.garmentType)).toEqual(['JACKET', 'TROUSERS']);

      // Đổi thẳng trong DB (luật BR-CAT-20.5 chặn qua API): Áo vest mất Biến thể bán được.
      await prisma.productVariant.update({ where: { id: jacket.variantId! }, data: { status: 'ARCHIVED' } });
      const invalid = await request(server()).get(`/api/v1/products/${suitId}`).expect(200);
      expect(invalid.body.suitComponents).toEqual([]);
      expect(invalid.body.readyToWear).toMatchObject({ enabled: true, minPrice: null, inStock: false });
    });
  });

  it('ADR 0020: adding the components variants to the cart and placing COD makes one line per variant and decrements each [TC-SUIT-008]', async () => {
    const { suitId } = await activeSuit();
    const detail = await request(server()).get(`/api/v1/products/${suitId}`).expect(200);
    const [jacketVariant, , waistcoatVariant] = detail.body.suitComponents.map((c: { variants: { id: string }[] }) => c.variants[0].id);

    const auth = `Bearer ${customerToken}`;
    for (const variantId of [jacketVariant, waistcoatVariant]) {
      await request(server()).post('/api/v1/cart/me/items').set('Authorization', auth).send({ variantId, quantity: 1 }).expect(201);
    }
    await request(server()).post('/api/v1/cart/me/items').set('Authorization', auth).send({ variantId: suitId, quantity: 1 }).expect(404);
    const lines = (await request(server()).get('/api/v1/cart/me').set('Authorization', auth).expect(200)).body.items as {
      variantId: string;
      quantity: number;
    }[];

    const quote = await request(server())
      .post('/api/v1/checkout/quote')
      .set('Authorization', auth)
      .send({
        items: lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
        contactName: 'Suit Buyer',
        contactPhone: PHONE,
        shippingProvinceCode: '79',
        shippingWardCode: '26740',
        shippingAddress: '1 Le Loi',
      })
      .expect(201);
    quoteIds.push(quote.body.quoteId as string);
    await request(server())
      .post('/api/v1/checkout/orders/COD')
      .set('Authorization', auth)
      .set('Idempotency-Key', `${IDEMPOTENCY_PREFIX}${randomUUID()}`)
      .send({ quoteId: quote.body.quoteId })
      .expect(201);

    const order = await prisma.order.findUniqueOrThrow({ where: { quoteId: quote.body.quoteId }, include: { items: true } });
    expect(order.items.map((item) => [item.variantId, item.quantity]).sort()).toEqual(
      [
        [jacketVariant, 1],
        [waistcoatVariant, 1],
      ].sort(),
    );
    expect(order.items.reduce((sum, item) => sum + item.unitPrice * BigInt(item.quantity), 0n)).toBe(3_800_000n);
    expect((await prisma.inventory.findUniqueOrThrow({ where: { variantId: jacketVariant } })).quantity).toBe(1);
    expect((await prisma.inventory.findUniqueOrThrow({ where: { variantId: waistcoatVariant } })).quantity).toBe(3);
  });
});
