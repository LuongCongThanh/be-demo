import { InventoryOverviewService } from '#src/modules/inventory/services/inventory-overview.service.js';
import { ActorDirectory } from '#src/modules/inventory/services/contracts/actor-directory.port.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import { VariantDirectory } from '#src/modules/inventory/services/contracts/variant-directory.port.js';
import type { InventoryMovement, VariantCard } from '#src/modules/inventory/models/inventory-overview.model.js';

class FakeActorDirectory extends ActorDirectory {
  fullNamesOf = vi.fn();
}

class FakeInventoryRepository extends InventoryRepository {
  findLevels = vi.fn();
  createLevel = vi.fn();
  setQuantity = vi.fn();
  decrementIfSufficient = vi.fn();
  addMovement = vi.fn();
  sumAwaitingQuantity = vi.fn();
  sumAwaitingQuantities = vi.fn();
  addAwaitingDispatch = vi.fn();
  createStockCount = vi.fn();
  findStockCount = vi.fn();
  confirmStockCount = vi.fn();
  findVariantIdsAvailableBelow = vi.fn();
  findMovements = vi.fn();
  findAwaitingDispatch = vi.fn();
  incrementQuantity = vi.fn();
  removeAwaitingDispatch = vi.fn();
  createReservations = vi.fn();
  convertActiveReservations = vi.fn();
  releaseActiveReservations = vi.fn();
}

class FakeVariantDirectory extends VariantDirectory {
  search = vi.fn();
  describe = vi.fn();
}

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const STAFF = '33333333-3333-4333-8333-333333333333';

function card(variantId: string, sku: string): VariantCard {
  return {
    variantId,
    sku,
    productId: '99999999-9999-4999-8999-999999999999',
    productName: 'Áo sơ mi',
    status: 'ACTIVE',
    size: { id: 's', code: 'M', name: 'M' },
    color: { id: 'c', code: 'WHITE', name: 'Trắng' },
  };
}

function movement(overrides: Partial<InventoryMovement>): InventoryMovement {
  return {
    id: 'm1',
    createdAt: new Date('2026-12-21T00:00:00Z'),
    variantId: A,
    type: 'ADJUSTMENT',
    quantityDelta: 1,
    beforeQuantity: 1,
    afterQuantity: 2,
    reason: 'DAMAGED',
    note: null,
    orderId: null,
    actorUserId: STAFF,
    ...overrides,
  };
}

function setup() {
  const repository = new FakeInventoryRepository();
  const variants = new FakeVariantDirectory();
  const actors = new FakeActorDirectory();
  repository.findLevels.mockResolvedValue([
    { variantId: A, quantity: 10, reserved: 3 },
    { variantId: B, quantity: 2, reserved: 5 },
  ]);
  repository.sumAwaitingQuantities.mockResolvedValue(new Map([[A, 4]]));
  return { service: new InventoryOverviewService(repository, variants, actors), repository, variants, actors };
}

describe('InventoryOverviewService.listStock', () => {
  it('US-702 AC1: each row has stock, reserved, awaiting dispatch and a never-negative available quantity', async () => {
    const { service, variants } = setup();
    variants.search.mockResolvedValue({ data: [card(A, 'SKU-A'), card(B, 'SKU-B')], meta: { page: 1, limit: 20, total: 2, totalPages: 1 } });

    const page = await service.listStock({ q: 'ao', page: 1, limit: 20 });

    expect(variants.search).toHaveBeenCalledWith({ q: 'ao', variantIds: undefined, page: 1, limit: 20 });
    expect(page.data).toEqual([
      expect.objectContaining({
        variantId: A,
        sku: 'SKU-A',
        stockQuantity: 10,
        reservedQuantity: 3,
        awaitingDispatchQuantity: 4,
        availableQuantity: 7,
      }),
      expect.objectContaining({ variantId: B, stockQuantity: 2, reservedQuantity: 5, awaitingDispatchQuantity: 0, availableQuantity: 0 }),
    ]);
    expect(page.meta.total).toBe(2);
  });

  it('US-702 AC2: availableBelow limits the search to the Variants inventory finds below the threshold', async () => {
    const { service, repository, variants } = setup();
    repository.findVariantIdsAvailableBelow.mockResolvedValue([B]);
    variants.search.mockResolvedValue({ data: [card(B, 'SKU-B')], meta: { page: 2, limit: 10, total: 11, totalPages: 2 } });

    await service.listStock({ availableBelow: 5, page: 2, limit: 10 });

    expect(repository.findVariantIdsAvailableBelow).toHaveBeenCalledWith(5);
    expect(variants.search).toHaveBeenCalledWith({ q: undefined, variantIds: [B], page: 2, limit: 10 });
  });

  it('US-702 AC2: no Variant below the threshold is an empty page without searching the catalog', async () => {
    const { service, repository, variants } = setup();
    repository.findVariantIdsAvailableBelow.mockResolvedValue([]);

    await expect(service.listStock({ availableBelow: 0, page: 1, limit: 20 })).resolves.toEqual({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    expect(variants.search).not.toHaveBeenCalled();
  });
});

describe('InventoryOverviewService.listMovements', () => {
  it('BR-INV-09: rows carry the SKU and the actor name; a SALE has no actor and an order', async () => {
    const { service, repository, variants, actors } = setup();
    const query = { variantId: A, page: 1, limit: 20 };
    repository.findMovements.mockResolvedValue({
      data: [movement({ id: 'm2', type: 'SALE', actorUserId: null, reason: null, orderId: 'o1' }), movement({})],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });
    variants.describe.mockResolvedValue([card(A, 'SKU-A')]);
    actors.fullNamesOf.mockResolvedValue(new Map([[STAFF, 'Nguyễn Văn A']]));

    const page = await service.listMovements(query);

    expect(repository.findMovements).toHaveBeenCalledWith(query);
    expect(variants.describe).toHaveBeenCalledWith([A]);
    expect(actors.fullNamesOf).toHaveBeenCalledWith([STAFF]);
    expect(page.data).toEqual([
      expect.objectContaining({ id: 'm2', sku: 'SKU-A', orderId: 'o1', actorUserId: null, actorName: null }),
      expect.objectContaining({ id: 'm1', sku: 'SKU-A', actorUserId: STAFF, actorName: 'Nguyễn Văn A' }),
    ]);
  });
});
