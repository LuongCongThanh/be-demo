import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { InsufficientStockError, InventoryService } from '#src/modules/inventory/services/inventory.service.js';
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
  createReservations = vi.fn();
  convertActiveReservations = vi.fn();
  releaseActiveReservations = vi.fn();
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

describe('InventoryService.getAvailability', () => {
  // The repository already sums only ACTIVE reservations that have not expired (Ticket 88 AC02).
  it.each([
    ['no reservation', 5, 0, 5],
    ['reserved one below stock', 5, 4, 1],
    ['reserved equal to stock', 5, 5, 0],
    ['reserved above stock', 5, 6, 0],
  ])('BR-INV-02: %s gives available = max(0, stock - reserved)', async (_case, quantity, reserved, available) => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([{ variantId: A, quantity, reserved }]);

    await expect(service.getAvailability([A])).resolves.toEqual([{ variantId: A, quantity, availableQuantity: available }]);
  });

  it('BR-INV-02: a Variant without a stock row is 0 in stock and 0 available, in the order asked', async () => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([{ variantId: A, quantity: 2, reserved: 1 }]);

    await expect(service.getAvailability([B, A], { lockForUpdate: true })).resolves.toEqual([
      { variantId: B, quantity: 0, availableQuantity: 0 },
      { variantId: A, quantity: 2, availableQuantity: 1 },
    ]);
    expect(repository.findLevels).toHaveBeenCalledWith([B, A], { lockForUpdate: true });
  });
});

describe('InventoryService.commitStockForOrder', () => {
  it('BR-INV-09: writes one SALE movement per variant with the order, a negative delta and no actor', async () => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([
      { variantId: A, quantity: 10, reserved: 2 },
      { variantId: B, quantity: 3, reserved: 0 },
    ]);
    repository.decrementIfSufficient.mockResolvedValue(true);

    await service.commitStockForOrder(ORDER, [
      { variantId: A, quantity: 4 },
      { variantId: B, quantity: 1 },
    ]);

    // Ticket 88: the adapter reads the reservations itself, so no reserved count is passed in.
    expect(repository.decrementIfSufficient).toHaveBeenCalledWith(A, 4);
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
    });
    expect(repository.addMovement).toHaveBeenCalledWith(
      expect.objectContaining({ variantId: B, quantityDelta: -1, beforeQuantity: 3, afterQuantity: 2 }),
    );
    expect(repository.addAwaitingDispatch).toHaveBeenCalledOnce();
  });

  it('BR-INV-09: a line without enough stock throws before its movement and before awaiting dispatch', async () => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([{ variantId: A, quantity: 1, reserved: 0 }]);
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
      { variantId: A, quantity: 6, reserved: 2 },
      { variantId: B, quantity: 2, reserved: 0 },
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
    });
    expect(repository.removeAwaitingDispatch).toHaveBeenCalledWith(ORDER);
  });

  it('BR-INV-09: a Staff cancellation records the Staff account on the CANCEL_RESTOCK movement [TC-SORD-006]', async () => {
    const { service, repository } = setup();
    repository.findAwaitingDispatch.mockResolvedValue([{ variantId: A, quantity: 1 }]);
    repository.findLevels.mockResolvedValue([{ variantId: A, quantity: 3, reserved: 0 }]);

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

describe('InventoryService.restockReturned', () => {
  it.each([
    [{ orderId: ORDER }, { type: 'RETURN_TO_SENDER', orderId: ORDER }],
    [
      { orderId: ORDER, returnId: 'return-1' },
      { type: 'RETURN_RESTOCK', orderId: ORDER, returnId: 'return-1' },
    ],
  ])('BR-INV-08, BR-INV-09: goods of %j go back to stock with one movement per variant [TC-RTN-008]', async (source, movement) => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([{ variantId: A, quantity: 6, reserved: 2 }]);

    await service.restockReturned(source, [{ variantId: A, quantity: 2 }], 'staff-1');

    expect(repository.findLevels).toHaveBeenCalledWith([A], { lockForUpdate: true });
    expect(repository.incrementQuantity.mock.calls).toEqual([[A, 2]]);
    expect(repository.addMovement.mock.calls).toEqual([
      [
        {
          ...movement,
          variantId: A,
          actorUserId: 'staff-1',
          reason: null,
          note: null,
          quantityDelta: 2,
          beforeQuantity: 6,
          afterQuantity: 8,
        },
      ],
    ]);
  });

  it('BR-INV-08: a quantity that is not a positive integer is refused before any change [TC-RTN-008]', async () => {
    const { service, repository } = setup();
    await expect(service.restockReturned({ orderId: ORDER }, [{ variantId: A, quantity: 0 }], 'staff-1')).rejects.toBeInstanceOf(InvalidInputError);
    expect(repository.incrementQuantity).not.toHaveBeenCalled();
  });
});

const EXPIRES_AT = new Date('2026-12-22T10:15:00Z');

describe('InventoryService.reserve', () => {
  it('BR-INV-05.1, BR-INV-06 AC03: with enough stock it locks the rows by ascending variantId and creates one ACTIVE reservation per line', async () => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([
      { variantId: A, quantity: 5, reserved: 2 },
      { variantId: B, quantity: 1, reserved: 0 },
    ]);
    const lines = [
      { variantId: B, quantity: 1 },
      { variantId: A, quantity: 3 },
    ];

    await service.reserve(ORDER, lines, EXPIRES_AT);

    expect(repository.findLevels).toHaveBeenCalledWith([A, B], { lockForUpdate: true });
    expect(repository.createReservations).toHaveBeenCalledWith(ORDER, lines, EXPIRES_AT);
    expect(repository.findLevels.mock.invocationCallOrder[0]).toBeLessThan(repository.createReservations.mock.invocationCallOrder[0]!);
  });

  it('BR-INV-06: short lines raise ConflictError naming each short Variant with its available quantity, and reserve nothing', async () => {
    const { service, repository } = setup();
    repository.findLevels.mockResolvedValue([
      { variantId: A, quantity: 5, reserved: 3 },
      { variantId: B, quantity: 4, reserved: 0 },
    ]);
    const missing = '33333333-3333-4333-8333-333333333333';

    const error = await service
      .reserve(
        ORDER,
        [
          { variantId: A, quantity: 3 },
          { variantId: B, quantity: 4 },
          { variantId: missing, quantity: 1 },
        ],
        EXPIRES_AT,
      )
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toBeInstanceOf(InsufficientStockError);
    expect((error as InsufficientStockError).shortages).toEqual([
      { variantId: A, available: 2 },
      { variantId: missing, available: 0 },
    ]);
    expect(repository.createReservations).not.toHaveBeenCalled();
  });

  it.each([
    ['a zero quantity', [{ variantId: A, quantity: 0 }]],
    ['a fractional quantity', [{ variantId: A, quantity: 1.5 }]],
    [
      'a duplicate Variant',
      [
        { variantId: A, quantity: 1 },
        { variantId: A, quantity: 2 },
      ],
    ],
  ])('ADR 0003 AC03: rejects %s before touching stock', async (_case, lines) => {
    const { service, repository } = setup();

    await expect(service.reserve(ORDER, lines, EXPIRES_AT)).rejects.toThrow(InvalidInputError);
    expect(repository.findLevels).not.toHaveBeenCalled();
  });
});

describe('InventoryService.convertReservations', () => {
  it('BR-INV-05.4, BR-INV-09 AC04: a win deducts stock, writes SALE movements and awaiting dispatch like commitStockForOrder', async () => {
    const { service, repository } = setup();
    const lines = [
      { variantId: A, quantity: 2 },
      { variantId: B, quantity: 1 },
    ];
    repository.convertActiveReservations.mockResolvedValue(lines);
    repository.findLevels.mockResolvedValue([
      { variantId: A, quantity: 6, reserved: 0 },
      { variantId: B, quantity: 1, reserved: 0 },
    ]);
    repository.decrementIfSufficient.mockResolvedValue(true);

    await expect(service.convertReservations(ORDER)).resolves.toEqual({ converted: true });

    expect(repository.findLevels).toHaveBeenCalledWith([A, B], { lockForUpdate: true });
    expect(repository.decrementIfSufficient).toHaveBeenCalledWith(A, 2);
    expect(repository.decrementIfSufficient).toHaveBeenCalledWith(B, 1);
    expect(repository.addMovement).toHaveBeenCalledWith({
      variantId: A,
      type: 'SALE',
      orderId: ORDER,
      actorUserId: null,
      reason: null,
      note: null,
      quantityDelta: -2,
      beforeQuantity: 6,
      afterQuantity: 4,
    });
    expect(repository.addAwaitingDispatch).toHaveBeenCalledWith(ORDER, lines);
  });

  it('ADR 0003 AC04: a lost conversion (expired, released or partial) returns converted false and deducts nothing', async () => {
    const { service, repository } = setup();
    repository.convertActiveReservations.mockResolvedValue(null);

    await expect(service.convertReservations(ORDER)).resolves.toEqual({ converted: false });

    expect(repository.convertActiveReservations).toHaveBeenCalledWith(ORDER);
    expect(repository.findLevels).not.toHaveBeenCalled();
    expect(repository.decrementIfSufficient).not.toHaveBeenCalled();
    expect(repository.addMovement).not.toHaveBeenCalled();
    expect(repository.addAwaitingDispatch).not.toHaveBeenCalled();
  });
});

describe('InventoryService.releaseReservations', () => {
  it.each(['RELEASED', 'EXPIRED'] as const)(
    'BR-INV-05.5, BR-INV-07 AC05: %s ends the ACTIVE reservations of the order and returns how many changed',
    async (status) => {
      const { service, repository } = setup();
      repository.releaseActiveReservations.mockResolvedValue(2);

      await expect(service.releaseReservations(ORDER, status)).resolves.toBe(2);
      expect(repository.releaseActiveReservations).toHaveBeenCalledWith(ORDER, status);
    },
  );

  it('ADR 0003 AC05: when the other side already won, no ACTIVE row is left and 0 changed is not an error', async () => {
    const { service, repository } = setup();
    repository.releaseActiveReservations.mockResolvedValue(0);

    await expect(service.releaseReservations(ORDER, 'EXPIRED')).resolves.toBe(0);
  });

  it('ADR 0003 AC05: rejects a status other than RELEASED or EXPIRED', async () => {
    const { service, repository } = setup();

    await expect(service.releaseReservations(ORDER, 'CONVERTED' as 'RELEASED')).rejects.toThrow(InvalidInputError);
    expect(repository.releaseActiveReservations).not.toHaveBeenCalled();
  });
});

describe('InventoryService.clearAwaitingDispatch', () => {
  it('BR-INV-10: a shipped order leaves the awaiting-dispatch list without touching stock or writing a movement', async () => {
    const { service, repository } = setup();

    await service.clearAwaitingDispatch(ORDER);

    expect(repository.removeAwaitingDispatch).toHaveBeenCalledWith(ORDER);
    expect(repository.incrementQuantity).not.toHaveBeenCalled();
    expect(repository.addMovement).not.toHaveBeenCalled();
  });
});
