import { ConflictError } from '#src/common/errors/business-errors.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';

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
}

class FakeTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

const ORDER = '44444444-4444-4444-8444-444444444444';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

function setup() {
  const repository = new FakeInventoryRepository();
  return { service: new InventoryService(repository, new FakeTransactionRunner()), repository };
}

describe('InventoryService.commitStockForOrder', () => {
  it('BR-INV-09: writes one SALE movement per variant with the order, a negative delta and no actor', async () => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([
      { variantId: A, quantity: 10, reservedQuantity: 2 },
      { variantId: B, quantity: 3, reservedQuantity: 0 },
    ]);
    repository.decrementIfSufficient.mockResolvedValue(true);

    await service.commitStockForOrder(ORDER, [
      { variantId: A, quantity: 4 },
      { variantId: B, quantity: 1 },
    ]);

    expect(repository.addMovement).toHaveBeenCalledTimes(2);
    expect(repository.addMovement).toHaveBeenCalledWith({
      variantId: A,
      type: 'SALE',
      orderId: ORDER,
      actorUserId: null,
      reason: null,
      note: null,
      quantityDelta: -4,
      beforeQuantity: 10,
      afterQuantity: 6,
      beforeReserved: 2,
      afterReserved: 2,
    });
    expect(repository.addMovement).toHaveBeenCalledWith(
      expect.objectContaining({ variantId: B, quantityDelta: -1, beforeQuantity: 3, afterQuantity: 2 }),
    );
    expect(repository.addAwaitingDispatch).toHaveBeenCalledOnce();
  });

  it('BR-INV-09: a line without enough stock throws before its movement and before awaiting dispatch', async () => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([{ variantId: A, quantity: 1, reservedQuantity: 0 }]);
    repository.decrementIfSufficient.mockResolvedValue(false);

    await expect(service.commitStockForOrder(ORDER, [{ variantId: A, quantity: 2 }])).rejects.toThrow(ConflictError);
    expect(repository.addMovement).not.toHaveBeenCalled();
    expect(repository.addAwaitingDispatch).not.toHaveBeenCalled();
  });
});

describe('InventoryService.returnAwaitingDispatch', () => {
  it('BR-INV-07, BR-INV-09: puts each awaiting line back in stock with one CANCEL_RESTOCK movement, then clears it [TC-ORD-005]', async () => {
    const { service, repository } = setup();
    repository.findAwaitingDispatch.mockResolvedValue([
      { variantId: B, quantity: 1 },
      { variantId: A, quantity: 4 },
    ]);
    repository.findLevels.mockResolvedValue([
      { variantId: A, quantity: 6, reservedQuantity: 2 },
      { variantId: B, quantity: 2, reservedQuantity: 0 },
    ]);

    await service.returnAwaitingDispatch(ORDER);

    expect(repository.findLevels).toHaveBeenCalledWith([B, A], { lockForUpdate: true });
    expect(repository.incrementQuantity).toHaveBeenCalledWith(A, 4);
    expect(repository.incrementQuantity).toHaveBeenCalledWith(B, 1);
    expect(repository.addMovement).toHaveBeenCalledTimes(2);
    expect(repository.addMovement).toHaveBeenCalledWith({
      variantId: A,
      type: 'CANCEL_RESTOCK',
      orderId: ORDER,
      actorUserId: null,
      reason: null,
      note: null,
      quantityDelta: 4,
      beforeQuantity: 6,
      afterQuantity: 10,
      beforeReserved: 2,
      afterReserved: 2,
    });
    expect(repository.removeAwaitingDispatch).toHaveBeenCalledWith(ORDER);
  });

  it('BR-INV-09: a Staff cancellation records the Staff account on the CANCEL_RESTOCK movement [TC-SORD-006]', async () => {
    const { service, repository } = setup();
    repository.findAwaitingDispatch.mockResolvedValue([{ variantId: A, quantity: 1 }]);
    repository.findLevels.mockResolvedValue([{ variantId: A, quantity: 3, reservedQuantity: 0 }]);

    await service.returnAwaitingDispatch(ORDER, 'staff-1');

    expect(repository.addMovement).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'CANCEL_RESTOCK', actorUserId: 'staff-1', quantityDelta: 1 }),
    );
  });

  it('an order with no awaiting dispatch changes nothing [TC-ORD-005]', async () => {
    const { service, repository } = setup();
    repository.findAwaitingDispatch.mockResolvedValue([]);

    await service.returnAwaitingDispatch(ORDER);

    expect(repository.findLevels).not.toHaveBeenCalled();
    expect(repository.incrementQuantity).not.toHaveBeenCalled();
    expect(repository.addMovement).not.toHaveBeenCalled();
    expect(repository.removeAwaitingDispatch).not.toHaveBeenCalled();
  });
});
