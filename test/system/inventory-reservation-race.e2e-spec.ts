import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { InsufficientStockError, InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { CatalogFixtures } from '../support/catalog-fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { inFifteenMinutes, ReservationFixtures } from '../support/reservation-fixtures.js';
import { TestAccounts } from '../support/test-accounts.js';

const EMAIL_DOMAIN = '@inventory-reservation-race.e2e-test.local';
const CODE_PREFIX = 'E2RR';
const PHONE_PREFIX = '0999882';

/** Chạy các thao tác cùng lúc: tất cả chờ một barrier rồi mới bắt đầu, nên không bên nào có lợi thế khởi động. */
async function raceAfterBarrier<T>(work: Array<() => Promise<T>>): Promise<PromiseSettledResult<T>[]> {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => (release = resolve));
  const settled = Promise.allSettled(work.map((run) => barrier.then(run)));
  release();
  return settled;
}

/** Giữ hàng chạy song song trên PostgreSQL thật: khoá dòng tồn và điều kiện `status = 'ACTIVE'` (Ticket 88, ADR 0003). */
describe('Inventory reservations under concurrency (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let reservations: ReservationFixtures;
  let inventory: InventoryService;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    inventory = app.get(InventoryService, { strict: false });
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

  it('BR-INV-02, BR-INV-06: two reserves of the last unit at once: exactly one succeeds and available stays at 0 [TC-RSV-008]', async () => {
    const variantId = await variant(1);
    const [first, second] = [await reservations.order(), await reservations.order()];

    const results = await raceAfterBarrier(
      [first, second].map((orderId) => () => inventory.reserve(orderId, [{ variantId, quantity: 1 }], inFifteenMinutes())),
    );

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const refused = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason).toBeInstanceOf(InsufficientStockError);
    expect((refused.reason as InsufficientStockError).shortages).toEqual([{ variantId, available: 0 }]);
    expect(await prisma.inventoryReservation.count({ where: { variantId, status: 'ACTIVE' } })).toBe(1);
    await expect(inventory.getAvailability([variantId])).resolves.toEqual([{ variantId, quantity: 1, availableQuantity: 0 }]);
  });

  it('ADR 0003 AC05: convert and release of one order at once: exactly one side changes the ACTIVE rows [TC-RSV-011]', async () => {
    const variantId = await variant(20);
    const rounds = 5;
    let converted = 0;
    for (let round = 0; round < rounds; round += 1) {
      const orderId = await reservations.order();
      await inventory.reserve(orderId, [{ variantId, quantity: 2 }], inFifteenMinutes());

      const [convert, release] = await raceAfterBarrier<unknown>([
        () => inventory.convertReservations(orderId),
        () => inventory.releaseReservations(orderId, 'EXPIRED'),
      ]);

      expect(convert).toMatchObject({ status: 'fulfilled' });
      expect(release).toMatchObject({ status: 'fulfilled' });
      const won = (convert as PromiseFulfilledResult<{ converted: boolean }>).value.converted;
      const released = (release as PromiseFulfilledResult<number>).value;
      // Exactly one side wins: the release changes the row only when the conversion lost.
      expect(released).toBe(won ? 0 : 1);
      expect((await reservations.reservationsOf(orderId)).map((row) => row.status)).toEqual([won ? 'CONVERTED' : 'EXPIRED']);
      expect(await prisma.inventoryMovement.count({ where: { orderId, type: 'SALE' } })).toBe(won ? 1 : 0);
      expect(await prisma.awaitingDispatchItem.count({ where: { orderId } })).toBe(won ? 1 : 0);
      if (won) converted += 1;
    }

    // Stock only moved for the conversions that won; nothing stays reserved.
    await expect(inventory.getAvailability([variantId])).resolves.toEqual([
      { variantId, quantity: 20 - 2 * converted, availableQuantity: 20 - 2 * converted },
    ]);
  });
});
