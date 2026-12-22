import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InsufficientStockError, InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { inFifteenMinutes, ReservationFixtures } from '../support/reservation-fixtures.js';
import { TestAccounts } from '../support/test-accounts.js';

const EMAIL_DOMAIN = '@inventory-reservation.e2e-test.local';
const CODE_PREFIX = 'E2RS';
const PHONE_PREFIX = '0999881';

/** Giữ hàng là bản ghi `inventory_reservations` trên PostgreSQL thật (Ticket 88, ADR 0003). */
describe('Inventory reservations on PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let reservations: ReservationFixtures;
  let inventory: InventoryService;
  let transactions: TransactionRunner;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    inventory = app.get(InventoryService, { strict: false });
    transactions = app.get(TransactionRunner, { strict: false });
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    const admin = await accounts.create('ADMIN');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
    reservations = new ReservationFixtures(prisma, PHONE_PREFIX);
  });

  afterAll(async () => {
    await reservations.cleanup();
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  async function variant(stock: number) {
    return catalog.variant(await catalog.activeProduct(), { stock });
  }

  const available = async (variantId: string) => (await inventory.getAvailability([variantId]))[0]?.availableQuantity;

  describe('table constraints (AC01)', () => {
    it('ADR 0003 AC01: the partial unique key refuses a second ACTIVE row for one order and Variant and accepts one after release [TC-RSV-001]', async () => {
      const variantId = await variant(10);
      const orderId = await reservations.reserve(variantId, 1);

      await expect(reservations.reserve(variantId, 2, { orderId })).rejects.toMatchObject({ code: 'P2002' });

      await prisma.inventoryReservation.updateMany({ where: { orderId }, data: { status: 'RELEASED', resolvedAt: new Date() } });
      await reservations.reserve(variantId, 2, { orderId });
      expect((await reservations.reservationsOf(orderId)).map((row) => [row.status, row.quantity]).sort()).toEqual([
        ['ACTIVE', 2],
        ['RELEASED', 1],
      ]);
    });

    it('ADR 0003 AC01: the CHECK constraint refuses a reservation of quantity 0 [TC-RSV-002]', async () => {
      const variantId = await variant(10);
      const orderId = await reservations.order();

      await expect(reservations.reserve(variantId, 0, { orderId })).rejects.toThrow(/inventory_reservations_quantity_ck/);
      expect(await reservations.reservationsOf(orderId)).toEqual([]);
      await reservations.reserve(variantId, 1, { orderId });
      expect(await reservations.reservationsOf(orderId)).toHaveLength(1);
    });
  });

  describe('available quantity (AC02)', () => {
    it('BR-INV-02: only ACTIVE reservations that have not expired lower available; an expired one does not [TC-RSV-003]', async () => {
      const variantId = await variant(5);
      expect(await available(variantId)).toBe(5);

      await reservations.reserve(variantId, 2, { expiresAt: new Date(Date.now() - 60_000) });
      expect(await available(variantId)).toBe(5);

      await reservations.reserve(variantId, 1, { status: 'RELEASED' });
      await reservations.reserve(variantId, 1, { status: 'CONVERTED' });
      expect(await available(variantId)).toBe(5);

      await reservations.reserve(variantId, 3);
      expect(await available(variantId)).toBe(2);

      await reservations.reserve(variantId, 4);
      // Reserved above stock never makes available negative.
      expect(await inventory.getAvailability([variantId])).toEqual([{ variantId, quantity: 5, availableQuantity: 0 }]);
    });
  });

  describe('reserve (AC03)', () => {
    it('BR-INV-06: a short line rolls back the caller transaction, so no reservation is left behind [TC-RSV-007]', async () => {
      const plenty = await variant(5);
      const scarce = await variant(1);
      const orderId = await reservations.order();

      const refused = await inventory
        .reserve(
          orderId,
          [
            { variantId: plenty, quantity: 2 },
            { variantId: scarce, quantity: 2 },
          ],
          inFifteenMinutes(),
        )
        .catch((error: unknown) => error);
      expect(refused).toBeInstanceOf(InsufficientStockError);
      expect((refused as InsufficientStockError).shortages).toEqual([{ variantId: scarce, available: 1 }]);
      expect(await reservations.reservationsOf(orderId)).toEqual([]);

      // Inside the caller's transaction: a later short reserve undoes the earlier one too.
      await expect(
        transactions.run(async () => {
          await inventory.reserve(orderId, [{ variantId: plenty, quantity: 2 }], inFifteenMinutes());
          await inventory.reserve(orderId, [{ variantId: scarce, quantity: 2 }], inFifteenMinutes());
        }),
      ).rejects.toThrow(InsufficientStockError);
      expect(await reservations.reservationsOf(orderId)).toEqual([]);
      expect(await available(plenty)).toBe(5);

      await inventory.reserve(orderId, [{ variantId: plenty, quantity: 2 }], inFifteenMinutes());
      expect(await reservations.reservationsOf(orderId)).toEqual([expect.objectContaining({ variantId: plenty, quantity: 2, status: 'ACTIVE' })]);
      expect(await available(plenty)).toBe(3);
    });
  });

  describe('convertReservations (AC04)', () => {
    it('BR-INV-05.4, BR-INV-09 AC04: converting ACTIVE unexpired reservations deducts stock, writes SALE movements and awaiting dispatch [TC-RSV-010]', async () => {
      const first = await variant(5);
      const second = await variant(2);
      const orderId = await reservations.order();
      await inventory.reserve(
        orderId,
        [
          { variantId: first, quantity: 3 },
          { variantId: second, quantity: 2 },
        ],
        inFifteenMinutes(),
      );
      expect(await available(second)).toBe(0);

      await expect(inventory.convertReservations(orderId)).resolves.toEqual({ converted: true });

      const rows = await reservations.reservationsOf(orderId);
      expect(rows.map((row) => row.status)).toEqual(['CONVERTED', 'CONVERTED']);
      expect(rows.every((row) => row.resolvedAt !== null)).toBe(true);
      await expect(inventory.getAvailability([first, second])).resolves.toEqual([
        { variantId: first, quantity: 2, availableQuantity: 2 },
        { variantId: second, quantity: 0, availableQuantity: 0 },
      ]);
      expect(await prisma.inventoryMovement.findMany({ where: { orderId }, orderBy: { variantId: 'asc' } })).toEqual(
        [
          { variantId: first, quantityDelta: -3, beforeQuantity: 5, afterQuantity: 2 },
          { variantId: second, quantityDelta: -2, beforeQuantity: 2, afterQuantity: 0 },
        ]
          .sort((a, b) => (a.variantId < b.variantId ? -1 : 1))
          .map((movement) => expect.objectContaining({ ...movement, type: 'SALE', actorUserId: null })),
      );
      expect(
        (await prisma.awaitingDispatchItem.findMany({ where: { orderId } })).map(({ variantId, quantity }) => ({ variantId, quantity })),
      ).toEqual(
        expect.arrayContaining([
          { variantId: first, quantity: 3 },
          { variantId: second, quantity: 2 },
        ]),
      );

      // A second conversion of the same order loses: nothing is ACTIVE any more.
      await expect(inventory.convertReservations(orderId)).resolves.toEqual({ converted: false });
      expect(await available(first)).toBe(2);
    });

    it('ADR 0003 AC04: converting after expiry, after release, or with one line released loses and changes nothing [TC-RSV-009]', async () => {
      const variantId = await variant(6);
      const other = await variant(6);

      const expired = await reservations.order();
      await inventory.reserve(expired, [{ variantId, quantity: 1 }], new Date(Date.now() - 60_000));
      await expect(inventory.convertReservations(expired)).resolves.toEqual({ converted: false });
      expect((await reservations.reservationsOf(expired)).map((row) => row.status)).toEqual(['ACTIVE']);

      const released = await reservations.order();
      await inventory.reserve(released, [{ variantId, quantity: 1 }], inFifteenMinutes());
      await inventory.releaseReservations(released, 'RELEASED');
      await expect(inventory.convertReservations(released)).resolves.toEqual({ converted: false });

      // One of two lines no longer ACTIVE: no partial conversion, the other line stays ACTIVE.
      const partial = await reservations.order();
      await reservations.reserve(variantId, 1, { orderId: partial, status: 'RELEASED' });
      await reservations.reserve(other, 2, { orderId: partial });
      await expect(inventory.convertReservations(partial)).resolves.toEqual({ converted: false });
      expect((await reservations.reservationsOf(partial)).map((row) => row.status).sort()).toEqual(['ACTIVE', 'RELEASED']);

      await expect(inventory.getAvailability([variantId, other])).resolves.toEqual([
        { variantId, quantity: 6, availableQuantity: 6 },
        { variantId: other, quantity: 6, availableQuantity: 4 },
      ]);
      expect(await prisma.inventoryMovement.count({ where: { orderId: { in: [expired, released, partial] } } })).toBe(0);
    });
  });

  describe('releaseReservations (AC05)', () => {
    it('BR-INV-05.5 AC05: release EXPIRED changes only ACTIVE rows and records resolved_at; a second release changes 0 [TC-RSV-012]', async () => {
      const variantId = await variant(4);
      const other = await variant(4);
      const orderId = await reservations.order();
      await inventory.reserve(
        orderId,
        [
          { variantId, quantity: 1 },
          { variantId: other, quantity: 2 },
        ],
        inFifteenMinutes(),
      );
      const converted = await reservations.order();
      await inventory.reserve(converted, [{ variantId, quantity: 1 }], inFifteenMinutes());
      await inventory.convertReservations(converted);

      await expect(inventory.releaseReservations(orderId, 'EXPIRED')).resolves.toBe(2);
      const rows = await reservations.reservationsOf(orderId);
      expect(rows.map((row) => row.status)).toEqual(['EXPIRED', 'EXPIRED']);
      expect(rows.every((row) => row.resolvedAt instanceof Date)).toBe(true);
      await expect(inventory.releaseReservations(orderId, 'RELEASED')).resolves.toBe(0);
      expect((await reservations.reservationsOf(orderId)).map((row) => row.status)).toEqual(['EXPIRED', 'EXPIRED']);

      // A converted reservation is not ACTIVE: release leaves it CONVERTED.
      await expect(inventory.releaseReservations(converted, 'EXPIRED')).resolves.toBe(0);
      expect((await reservations.reservationsOf(converted)).map((row) => row.status)).toEqual(['CONVERTED']);
      await expect(inventory.getAvailability([variantId, other])).resolves.toEqual([
        { variantId, quantity: 3, availableQuantity: 3 },
        { variantId: other, quantity: 4, availableQuantity: 4 },
      ]);
    });
  });
});
