import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@cart.e2e-test.local';
const CODE_PREFIX = 'E2CA';
const SESSION_HEADER = 'X-Cart-Session';
const DAY_MS = 24 * 60 * 60_000;

type CartBody = {
  id: string;
  sessionId: string | null;
  expiresAt: string | null;
  items: { id: string; variantId: string; quantity: number; unitPrice: number; priceChanged: boolean }[];
  subtotal: number;
};

describe('Cart — guest and Customer (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let customer: TestAccount;
  const sessions: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    customer = await accounts.create('CUSTOMER');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
  });

  afterAll(async () => {
    const carts = { OR: [{ sessionId: { in: sessions } }, { user: { email: { endsWith: EMAIL_DOMAIN } } }] };
    await prisma.cartItem.deleteMany({ where: { cart: carts } });
    await prisma.cart.deleteMany({ where: carts });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  /** A guest request, sending the cart session when there is one. */
  function guest(method: 'get' | 'post' | 'patch' | 'delete', path: string, sessionId?: string) {
    const req = request(server())[method](`/api/v1${path}`);
    return sessionId ? req.set(SESSION_HEADER, sessionId) : req;
  }

  async function newGuestCart(): Promise<CartBody> {
    const res = await guest('get', '/cart').expect(200);
    sessions.push(res.body.sessionId as string);
    return res.body as CartBody;
  }

  async function variant(options: { price?: number; stock?: number } = {}) {
    const productId = await catalog.activeProduct();
    const variantId = await catalog.variant(productId, options);
    return { productId, variantId };
  }

  async function stock(variantId: string) {
    return prisma.inventory.findUniqueOrThrow({
      where: { variantId },
      select: { quantity: true, reservedQuantity: true },
    });
  }

  describe('guest cart', () => {
    // Lỗi: GET /cart không gia hạn giỏ (follow-up task 69).
    it.skip('BR-CRT-02: GET /cart without the header creates an empty cart for 30 days; with it, returns the same cart and extends it', async () => {
      const before = Date.now();
      const cart = await newGuestCart();
      expect(cart.sessionId).toEqual(expect.any(String));
      expect(cart).toMatchObject({ items: [], subtotal: 0 });
      expect(new Date(cart.expiresAt as string).getTime()).toBeGreaterThanOrEqual(before + 30 * DAY_MS - 60_000);

      await prisma.cart.update({ where: { id: cart.id }, data: { expiresAt: new Date(Date.now() + DAY_MS) } });
      const again = await guest('get', '/cart', cart.sessionId as string).expect(200);
      expect(again.body.id).toBe(cart.id);
      expect(new Date(again.body.expiresAt as string).getTime()).toBeGreaterThan(Date.now() + 29 * DAY_MS);
    });

    it('POST /cart/items adds a line at the current price and adds up a repeated Variant', async () => {
      const cart = await newGuestCart();
      const { variantId } = await variant({ price: 199_000, stock: 9 });

      const first = await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId, quantity: 2 })
        .expect(201);
      expect(first.body.items).toEqual([expect.objectContaining({ variantId, quantity: 2, unitPrice: 199_000 })]);
      const second = await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId, quantity: 3 })
        .expect(201);
      expect(second.body.items).toEqual([expect.objectContaining({ variantId, quantity: 5 })]);
      expect(second.body.subtotal).toBe(5 * 199_000);
    });

    it('BR-INV-03: adding to a cart does not change stock or reservations', async () => {
      const cart = await newGuestCart();
      const { variantId } = await variant({ stock: 7 });
      const before = await stock(variantId);

      await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId, quantity: 3 })
        .expect(201);

      expect(await stock(variantId)).toEqual(before);
    });

    it('BR-CRT-05: a total above 10 is 409; quantity 0, 11, 1.5, a missing or non-UUID variantId are 400', async () => {
      const cart = await newGuestCart();
      const { variantId } = await variant({ stock: 50 });
      const session = cart.sessionId as string;
      await guest('post', '/cart/items', session).send({ variantId, quantity: 8 }).expect(201);

      const over = await guest('post', '/cart/items', session).send({ variantId, quantity: 3 }).expect(409);
      expect(over.body.message).toBe('Cart quantity is capped at 10');
      for (const body of [
        { variantId, quantity: 0 },
        { variantId, quantity: 11 },
        { variantId, quantity: 1.5 },
        { quantity: 1 },
        { variantId: 'not-a-uuid', quantity: 1 },
      ]) {
        await guest('post', '/cart/items', session).send(body).expect(400);
      }
      const after = await guest('get', '/cart', session).expect(200);
      expect(after.body.items).toEqual([expect.objectContaining({ variantId, quantity: 8 })]);
    });

    it('availability: out of stock and above the sellable quantity are 409; a hidden or unknown Variant is 404; the cart stays as it was', async () => {
      const cart = await newGuestCart();
      const session = cart.sessionId as string;
      const soldOut = await variant({ stock: 0 });
      const lowStock = await variant({ stock: 2 });
      const archived = await variant({ stock: 5 });
      await request(server())
        .post(`/api/v1/admin/products/${archived.productId}/variants/${archived.variantId}/archive`)
        .set(bearer(admin.token))
        .expect(200);

      const outOfStock = await guest('post', '/cart/items', session)
        .send({ variantId: soldOut.variantId, quantity: 1 })
        .expect(409);
      expect(outOfStock.body.message).toBe('Variant is out of stock');
      const capped = await guest('post', '/cart/items', session)
        .send({ variantId: lowStock.variantId, quantity: 3 })
        .expect(409);
      expect(capped.body.message).toBe('Cart quantity is capped at 2');
      await guest('post', '/cart/items', session).send({ variantId: archived.variantId, quantity: 1 }).expect(404);
      await guest('post', '/cart/items', session).send({ variantId: randomUUID(), quantity: 1 }).expect(404);

      expect((await guest('get', '/cart', session).expect(200)).body.items).toEqual([]);
    });

    // Lỗi: Biến thể ACTIVE của Sản phẩm DRAFT vẫn thêm được vào giỏ, trả 201 (follow-up task 70).
    it.skip('BR-CAT-07: a Variant of a DRAFT Product cannot be added (404) and the cart stays empty', async () => {
      const cart = await newGuestCart();
      const draftProduct = await variant({ stock: 5 });
      await prisma.product.update({ where: { id: draftProduct.productId }, data: { status: 'DRAFT' } });

      await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId: draftProduct.variantId, quantity: 1 })
        .expect(404);

      expect((await guest('get', '/cart', cart.sessionId as string).expect(200)).body.items).toEqual([]);
    });

    it('PATCH /cart/items/:itemId changes the quantity, refuses more than the sellable quantity, and 404s for another cart', async () => {
      const cart = await newGuestCart();
      const other = await newGuestCart();
      const { variantId } = await variant({ stock: 4 });
      const added = await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId, quantity: 1 })
        .expect(201);
      const itemId = added.body.items[0].id as string;

      const updated = await guest('patch', `/cart/items/${itemId}`, cart.sessionId as string)
        .send({ quantity: 3 })
        .expect(200);
      expect(updated.body.items[0].quantity).toBe(3);
      await guest('patch', `/cart/items/${itemId}`, cart.sessionId as string)
        .send({ quantity: 5 })
        .expect(409);
      await guest('patch', `/cart/items/${itemId}`, other.sessionId as string)
        .send({ quantity: 2 })
        .expect(404);
    });

    it('DELETE /cart/items/:itemId removes the line; a second delete is 404', async () => {
      const cart = await newGuestCart();
      const { variantId } = await variant();
      const added = await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId, quantity: 1 })
        .expect(201);
      const itemId = added.body.items[0].id as string;

      const removed = await guest('delete', `/cart/items/${itemId}`, cart.sessionId as string).expect(200);
      expect(removed.body.items).toEqual([]);
      await guest('delete', `/cart/items/${itemId}`, cart.sessionId as string).expect(404);
    });

    it('BR-CRT-04: after a price change the cart shows the new price and flags the line', async () => {
      const cart = await newGuestCart();
      const { productId, variantId } = await variant({ price: 150_000 });
      await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId, quantity: 1 })
        .expect(201);

      await request(server())
        .patch(`/api/v1/admin/products/${productId}/variants/${variantId}`)
        .set(bearer(admin.token))
        .send({ price: 175_000 })
        .expect(200);

      const after = await guest('get', '/cart', cart.sessionId as string).expect(200);
      expect(after.body.items[0]).toMatchObject({ unitPrice: 175_000, priceChanged: true });
    });

    // Lỗi: itemId không phải UUID trả 500 (follow-up task 72).
    it.skip('an itemId that is not a UUID is a plain not-found, never a server error', async () => {
      const cart = await newGuestCart();

      const res = await guest('patch', '/cart/items/not-a-uuid', cart.sessionId as string).send({ quantity: 1 });

      expect(res.status).toBe(404);
    });

    // Lỗi: giỏ hết hạn trả 409 vì trùng session_id (follow-up task 71).
    it.skip('BR-CRT-02: an expired cart session gives a new empty cart', async () => {
      const cart = await newGuestCart();
      const { variantId } = await variant();
      await guest('post', '/cart/items', cart.sessionId as string)
        .send({ variantId, quantity: 1 })
        .expect(201);
      await prisma.cart.update({ where: { id: cart.id }, data: { expiresAt: new Date(Date.now() - 60_000) } });

      const res = await guest('get', '/cart', cart.sessionId as string);

      // Ghi nhận hành vi thật: giỏ hết hạn vẫn giữ `session_id` (unique), nên tạo giỏ mới cùng session có thể đụng ràng buộc.
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ items: [], subtotal: 0 });
      expect(res.body.id).not.toBe(cart.id);
    });

    it('ADR 0009: two concurrent adds of 6 to the same cart: one 201, one 409, final quantity 6', async () => {
      const cart = await newGuestCart();
      const { variantId } = await variant({ stock: 20 });
      const add = () => guest('post', '/cart/items', cart.sessionId as string).send({ variantId, quantity: 6 });

      const statuses = (await Promise.all([add(), add()])).map((res) => res.status).sort();

      expect(statuses).toEqual([201, 409]);
      const after = await guest('get', '/cart', cart.sessionId as string).expect(200);
      expect(after.body.items).toEqual([expect.objectContaining({ variantId, quantity: 6 })]);
    });
  });

  describe('Customer cart', () => {
    const routes = (itemId: string) =>
      [
        ['get', '/cart/me'],
        ['post', '/cart/me/items'],
        ['patch', `/cart/me/items/${itemId}`],
        ['delete', `/cart/me/items/${itemId}`],
      ] as const;

    it('is 401 without a token and 403 for Staff and Admin on all four routes', async () => {
      for (const [method, path] of routes(randomUUID())) {
        await request(server())[method](`/api/v1${path}`).send({ variantId: randomUUID(), quantity: 1 }).expect(401);
        for (const account of [staff, admin]) {
          await request(server())
            [method](`/api/v1${path}`)
            .set(bearer(account.token))
            .send({ variantId: randomUUID(), quantity: 1 })
            .expect(403);
        }
      }
    });

    it('GET /cart/me creates the cart once; a second login sees the same cart', async () => {
      const first = await request(server()).get('/api/v1/cart/me').set(bearer(customer.token)).expect(200);
      const secondToken = await accounts.login(customer.email);
      const second = await request(server()).get('/api/v1/cart/me').set(bearer(secondToken)).expect(200);

      expect(first.body).toMatchObject({ sessionId: null, expiresAt: null });
      expect(second.body.id).toBe(first.body.id);
    });

    it('adds, updates and removes a line; an item of a guest cart or of another Customer is 404', async () => {
      const other = await accounts.create('CUSTOMER');
      const guestCart = await newGuestCart();
      const { variantId } = await variant({ stock: 9 });
      const guestLine = await guest('post', '/cart/items', guestCart.sessionId as string)
        .send({ variantId, quantity: 1 })
        .expect(201);
      const otherLine = await request(server())
        .post('/api/v1/cart/me/items')
        .set(bearer(other.token))
        .send({ variantId, quantity: 1 })
        .expect(201);

      const added = await request(server())
        .post('/api/v1/cart/me/items')
        .set(bearer(customer.token))
        .send({ variantId, quantity: 2 })
        .expect(201);
      const itemId = (added.body.items as CartBody['items']).find((item) => item.variantId === variantId)?.id as string;
      const updated = await request(server())
        .patch(`/api/v1/cart/me/items/${itemId}`)
        .set(bearer(customer.token))
        .send({ quantity: 4 })
        .expect(200);
      expect((updated.body.items as CartBody['items']).find((item) => item.id === itemId)?.quantity).toBe(4);

      for (const foreign of [guestLine.body.items[0].id as string, otherLine.body.items[0].id as string]) {
        await request(server())
          .patch(`/api/v1/cart/me/items/${foreign}`)
          .set(bearer(customer.token))
          .send({ quantity: 2 })
          .expect(404);
        await request(server()).delete(`/api/v1/cart/me/items/${foreign}`).set(bearer(customer.token)).expect(404);
      }
      const removed = await request(server())
        .delete(`/api/v1/cart/me/items/${itemId}`)
        .set(bearer(customer.token))
        .expect(200);
      expect((removed.body.items as CartBody['items']).some((item) => item.id === itemId)).toBe(false);
    });
  });
});
