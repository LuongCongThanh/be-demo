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

describe('Cart — signed-in Customer only (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  let customer: TestAccount;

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
    const carts = { user: { email: { endsWith: EMAIL_DOMAIN } } };
    await prisma.cartItem.deleteMany({ where: { cart: carts } });
    await prisma.cart.deleteMany({ where: carts });
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  /** A request of `token`'s Customer to their own cart. */
  function cart(token: string, method: 'get' | 'post' | 'patch' | 'delete', path = '') {
    return request(server())[method](`/api/v1/cart/me${path}`).set(bearer(token));
  }

  /** A new Customer, so each case starts from an empty cart. */
  async function buyer(): Promise<string> {
    return (await accounts.create('CUSTOMER')).token;
  }

  async function variant(options: { price?: number; stock?: number } = {}) {
    const productId = await catalog.activeProduct();
    const variantId = await catalog.variant(productId, options);
    return { productId, variantId };
  }

  /** Tồn kho và số Giữ hàng của Biến thể (Giữ hàng là bản ghi `inventory_reservations`, Ticket 88). */
  async function stock(variantId: string) {
    const { quantity } = await prisma.inventory.findUniqueOrThrow({ where: { variantId }, select: { quantity: true } });
    return { quantity, reservations: await prisma.inventoryReservation.count({ where: { variantId } }) };
  }

  describe('access (BR-CRT-01, ADR 0027)', () => {
    const routes = (itemId: string) =>
      [
        ['get', '/cart/me'],
        ['post', '/cart/me/items'],
        ['patch', `/cart/me/items/${itemId}`],
        ['delete', `/cart/me/items/${itemId}`],
      ] as const;

    it('BR-CRT-01: the guest cart routes and the cart merge are gone (404) [TC-CART-001]', async () => {
      const body = { variantId: randomUUID(), quantity: 1 };
      await request(server()).get('/api/v1/cart').expect(404);
      await request(server()).post('/api/v1/cart/items').send(body).expect(404);
      await request(server()).patch(`/api/v1/cart/items/${randomUUID()}`).send({ quantity: 1 }).expect(404);
      await request(server()).delete(`/api/v1/cart/items/${randomUUID()}`).expect(404);
      await request(server()).post('/api/v1/cart/merge').set(bearer(customer.token)).set('X-Cart-Session', randomUUID()).expect(404);
    });

    it('BR-CRT-01: every cart route is 401 without a token [TC-CART-002] and 403 for Staff and Admin [TC-CART-003]', async () => {
      for (const [method, path] of routes(randomUUID())) {
        await request(server())[method](`/api/v1${path}`).send({ variantId: randomUUID(), quantity: 1 }).expect(401);
        for (const account of [staff, admin]) {
          await request(server())[method](`/api/v1${path}`).set(bearer(account.token)).send({ variantId: randomUUID(), quantity: 1 }).expect(403);
        }
      }
    });

    it('BR-CRT-01: a cart without an owner is refused by the database [TC-CART-009]', async () => {
      await expect(prisma.$executeRaw`INSERT INTO carts (id, user_id, updated_at) VALUES (${randomUUID()}::uuid, NULL, now())`).rejects.toThrow();
    });
  });

  it('BR-CRT-01: the first cart read creates the cart once; a second login sees the same cart, with no session or expiry [TC-CART-004]', async () => {
    const first = await cart(customer.token, 'get').expect(200);
    const secondToken = await accounts.login(customer.email);
    const second = await cart(secondToken, 'get').expect(200);

    expect(first.body).not.toHaveProperty('sessionId');
    expect(first.body).not.toHaveProperty('expiresAt');
    expect(first.body).toMatchObject({ status: 'ACTIVE', items: [], subtotal: 0 });
    expect(second.body.id).toBe(first.body.id);
  });

  it('POST /cart/me/items adds a line at the current price and adds up a repeated Variant', async () => {
    const token = await buyer();
    const { variantId } = await variant({ price: 199_000, stock: 9 });

    const first = await cart(token, 'post', '/items').send({ variantId, quantity: 2 }).expect(201);
    expect(first.body.items).toEqual([expect.objectContaining({ variantId, quantity: 2, unitPrice: 199_000 })]);
    const second = await cart(token, 'post', '/items').send({ variantId, quantity: 3 }).expect(201);
    expect(second.body.items).toEqual([expect.objectContaining({ variantId, quantity: 5 })]);
    expect(second.body.subtotal).toBe(5 * 199_000);
  });

  it('BR-INV-03: adding to a cart does not change stock or reservations', async () => {
    const token = await buyer();
    const { variantId } = await variant({ stock: 7 });
    const before = await stock(variantId);

    await cart(token, 'post', '/items').send({ variantId, quantity: 3 }).expect(201);

    expect(await stock(variantId)).toEqual(before);
  });

  it('BR-CRT-05: a total above 10 is 409; quantity 0, 11, 1.5, a missing or non-UUID variantId are 400', async () => {
    const token = await buyer();
    const { variantId } = await variant({ stock: 50 });
    await cart(token, 'post', '/items').send({ variantId, quantity: 8 }).expect(201);

    const over = await cart(token, 'post', '/items').send({ variantId, quantity: 3 }).expect(409);
    expect(over.body.message).toBe('Cart quantity is capped at 10');
    for (const body of [
      { variantId, quantity: 0 },
      { variantId, quantity: 11 },
      { variantId, quantity: 1.5 },
      { quantity: 1 },
      { variantId: 'not-a-uuid', quantity: 1 },
    ]) {
      await cart(token, 'post', '/items').send(body).expect(400);
    }
    const after = await cart(token, 'get').expect(200);
    expect(after.body.items).toEqual([expect.objectContaining({ variantId, quantity: 8 })]);
  });

  it('availability: out of stock and above the sellable quantity are 409; a hidden or unknown Variant is 404; the cart stays as it was', async () => {
    const token = await buyer();
    const soldOut = await variant({ stock: 0 });
    const lowStock = await variant({ stock: 2 });
    const archived = await variant({ stock: 5 });
    await catalog.variant(archived.productId); // BR-CAT-20.5: an ACTIVE product keeps one active Variant when this one is archived
    await request(server())
      .post(`/api/v1/admin/products/${archived.productId}/variants/${archived.variantId}/archive`)
      .set(bearer(admin.token))
      .expect(200);

    const outOfStock = await cart(token, 'post', '/items').send({ variantId: soldOut.variantId, quantity: 1 }).expect(409);
    expect(outOfStock.body.message).toBe('Variant is out of stock');
    const capped = await cart(token, 'post', '/items').send({ variantId: lowStock.variantId, quantity: 3 }).expect(409);
    expect(capped.body.message).toBe('Cart quantity is capped at 2');
    await cart(token, 'post', '/items').send({ variantId: archived.variantId, quantity: 1 }).expect(404);
    await cart(token, 'post', '/items').send({ variantId: randomUUID(), quantity: 1 }).expect(404);

    expect((await cart(token, 'get').expect(200)).body.items).toEqual([]);
  });

  it('BR-CAT-01: a Variant of a product with ready-to-wear off cannot be added (404); the cart stays empty [TC-CART-007]', async () => {
    const token = await buyer();
    const bespokeOnly = await variant({ stock: 5 });
    await prisma.product.update({
      where: { id: bespokeOnly.productId },
      data: { readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: 3_500_000n },
    });

    await cart(token, 'post', '/items').send({ variantId: bespokeOnly.variantId, quantity: 1 }).expect(404);

    expect((await cart(token, 'get').expect(200)).body.items).toEqual([]);
  });

  it('BR-CAT-07: a Variant of a DRAFT Product cannot be added (404) and the cart stays empty [TC-CART-006]', async () => {
    const token = await buyer();
    const draftProduct = await variant({ stock: 5 });
    await prisma.product.update({ where: { id: draftProduct.productId }, data: { status: 'DRAFT' } });

    await cart(token, 'post', '/items').send({ variantId: draftProduct.variantId, quantity: 1 }).expect(404);

    expect((await cart(token, 'get').expect(200)).body.items).toEqual([]);
  });

  it('adds, updates and removes a line; an item of another Customer is 404', async () => {
    const token = await buyer();
    const other = await buyer();
    const { variantId } = await variant({ stock: 9 });
    const otherLine = await cart(other, 'post', '/items').send({ variantId, quantity: 1 }).expect(201);

    const added = await cart(token, 'post', '/items').send({ variantId, quantity: 2 }).expect(201);
    const itemId = added.body.items[0].id as string;
    const updated = await cart(token, 'patch', `/items/${itemId}`).send({ quantity: 4 }).expect(200);
    expect(updated.body.items[0].quantity).toBe(4);
    await cart(token, 'patch', `/items/${itemId}`).send({ quantity: 10 }).expect(409);

    const foreign = otherLine.body.items[0].id as string;
    await cart(token, 'patch', `/items/${foreign}`).send({ quantity: 2 }).expect(404);
    await cart(token, 'delete', `/items/${foreign}`).expect(404);
    const removed = await cart(token, 'delete', `/items/${itemId}`).expect(200);
    expect(removed.body.items).toEqual([]);
    await cart(token, 'delete', `/items/${itemId}`).expect(404);
  });

  it('an itemId that is not a UUID is 400 on PATCH and DELETE, never a server error [TC-CART-008]', async () => {
    const token = await buyer();

    await cart(token, 'patch', '/items/not-a-uuid').send({ quantity: 1 }).expect(400);
    await cart(token, 'delete', '/items/not-a-uuid').expect(400);
  });

  it('BR-CRT-04: after a price change the cart shows the new price and flags the line', async () => {
    const token = await buyer();
    const { productId, variantId } = await variant({ price: 150_000 });
    await cart(token, 'post', '/items').send({ variantId, quantity: 1 }).expect(201);

    await request(server())
      .patch(`/api/v1/admin/products/${productId}/variants/${variantId}`)
      .set(bearer(admin.token))
      .send({ price: 175_000 })
      .expect(200);

    const after = await cart(token, 'get').expect(200);
    expect(after.body.items[0]).toMatchObject({ unitPrice: 175_000, priceChanged: true });
  });

  it('ADR 0009: two concurrent adds of 6 to the same cart: one 201, one 409, final quantity 6', async () => {
    const token = await buyer();
    const { variantId } = await variant({ stock: 20 });
    await cart(token, 'get').expect(200);
    const add = () => cart(token, 'post', '/items').send({ variantId, quantity: 6 });

    const statuses = (await Promise.all([add(), add()])).map((res) => res.status).sort();

    expect(statuses).toEqual([201, 409]);
    const after = await cart(token, 'get').expect(200);
    expect(after.body.items).toEqual([expect.objectContaining({ variantId, quantity: 6 })]);
  });
});
