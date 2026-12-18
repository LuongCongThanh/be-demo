import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@cart-merge.e2e-test.local';
const CODE_PREFIX = 'E2CM';
const SESSION_HEADER = 'X-Cart-Session';

type Line = { variantId: string; quantity: number };

describe('Cart — merge a guest cart on login (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  const sessions: string[] = [];

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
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
  const merge = (token: string, sessionId?: string) => {
    const req = request(server()).post('/api/v1/cart/merge').set(bearer(token));
    return sessionId ? req.set(SESSION_HEADER, sessionId) : req;
  };

  async function variant(stock = 20) {
    const productId = await catalog.activeProduct();
    return { productId, variantId: await catalog.variant(productId, { stock }) };
  }

  /** A guest cart holding the given lines; returns its session. */
  async function guestCart(lines: Line[]): Promise<string> {
    const created = await request(server()).get('/api/v1/cart').expect(200);
    const sessionId = created.body.sessionId as string;
    sessions.push(sessionId);
    for (const line of lines) {
      await request(server()).post('/api/v1/cart/items').set(SESSION_HEADER, sessionId).send(line).expect(201);
    }
    return sessionId;
  }

  async function customerWith(lines: Line[]): Promise<TestAccount> {
    const customer = await accounts.create('CUSTOMER');
    for (const line of lines) {
      await request(server()).post('/api/v1/cart/me/items').set(bearer(customer.token)).send(line).expect(201);
    }
    return customer;
  }

  const quantities = (items: Line[]) => Object.fromEntries(items.map((item) => [item.variantId, item.quantity]));

  it('is 401 without a token, 403 for Staff, 400 without the header, 404 for an unknown session', async () => {
    const customer = await customerWith([]);
    const sessionId = await guestCart([]);

    await request(server()).post('/api/v1/cart/merge').set(SESSION_HEADER, sessionId).expect(401);
    await merge(staff.token, sessionId).expect(403);
    const missing = await merge(customer.token).expect(400);
    expect(missing.body.message).toBe('X-Cart-Session is required');
    await merge(customer.token, randomUUID()).expect(404);
  });

  it('is 404 for an expired or an already merged guest cart', async () => {
    const customer = await customerWith([]);
    const expired = await guestCart([]);
    await prisma.cart.update({ where: { sessionId: expired }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    const merged = await guestCart([]);
    await merge(customer.token, merged).expect(201);

    await merge(customer.token, expired).expect(404);
    await merge(customer.token, merged).expect(404);
  });

  it('BR-CRT-03: guest {A: 2, B: 1} + Customer {A: 3} → Customer {A: 5, B: 1}, no warnings, guest cart MERGED', async () => {
    const a = await variant();
    const b = await variant();
    const sessionId = await guestCart([
      { variantId: a.variantId, quantity: 2 },
      { variantId: b.variantId, quantity: 1 },
    ]);
    const customer = await customerWith([{ variantId: a.variantId, quantity: 3 }]);

    const res = await merge(customer.token, sessionId).expect(201);

    expect(quantities(res.body.items as Line[])).toEqual({ [a.variantId]: 5, [b.variantId]: 1 });
    expect(res.body.warnings).toEqual([]);
    expect((await prisma.cart.findUniqueOrThrow({ where: { sessionId } })).status).toBe('MERGED');
  });

  it('caps a sum above 10 or above the sellable quantity and warns with the final quantity', async () => {
    const overTen = await variant(50);
    const lowStock = await variant(4);
    const sessionId = await guestCart([
      { variantId: overTen.variantId, quantity: 6 },
      { variantId: lowStock.variantId, quantity: 3 },
    ]);
    const customer = await customerWith([
      { variantId: overTen.variantId, quantity: 7 },
      { variantId: lowStock.variantId, quantity: 2 },
    ]);

    const res = await merge(customer.token, sessionId).expect(201);

    expect(quantities(res.body.items as Line[])).toEqual({ [overTen.variantId]: 10, [lowStock.variantId]: 4 });
    expect(res.body.warnings).toEqual(
      expect.arrayContaining([
        { variantId: overTen.variantId, reason: 'Quantity capped', quantity: 10 },
        { variantId: lowStock.variantId, reason: 'Quantity capped', quantity: 4 },
      ]),
    );
  });

  it('warns Variant unavailable for an archived Variant and leaves it out of the Customer cart', async () => {
    const archived = await variant();
    await catalog.variant(archived.productId); // BR-CAT-20.5: an ACTIVE product keeps one active Variant when this one is archived
    const sessionId = await guestCart([{ variantId: archived.variantId, quantity: 1 }]);
    await request(server())
      .post(`/api/v1/admin/products/${archived.productId}/variants/${archived.variantId}/archive`)
      .set(bearer(admin.token))
      .expect(200);
    const customer = await customerWith([]);

    const res = await merge(customer.token, sessionId).expect(201);

    expect(res.body.items).toEqual([]);
    expect(res.body.warnings).toEqual([{ variantId: archived.variantId, reason: 'Variant unavailable', quantity: 0 }]);
  });

  it('creates the Customer cart when the Customer has none', async () => {
    const a = await variant();
    const sessionId = await guestCart([{ variantId: a.variantId, quantity: 2 }]);
    const customer = await customerWith([]);
    expect(await prisma.cart.count({ where: { userId: customer.id } })).toBe(0);

    const res = await merge(customer.token, sessionId).expect(201);

    expect(quantities(res.body.items as Line[])).toEqual({ [a.variantId]: 2 });
    expect(await prisma.cart.count({ where: { userId: customer.id, status: 'ACTIVE' } })).toBe(1);
  });

  it('ADR 0009: two concurrent merges of one session: one succeeds, one 404, quantities added once', async () => {
    const a = await variant();
    const sessionId = await guestCart([{ variantId: a.variantId, quantity: 2 }]);
    const customer = await customerWith([{ variantId: a.variantId, quantity: 1 }]);

    const statuses = (await Promise.all([merge(customer.token, sessionId), merge(customer.token, sessionId)])).map((res) => res.status).sort();

    expect(statuses).toEqual([201, 404]);
    const cart = await request(server()).get('/api/v1/cart/me').set(bearer(customer.token)).expect(200);
    expect(quantities(cart.body.items as Line[])).toEqual({ [a.variantId]: 3 });
  });
});
