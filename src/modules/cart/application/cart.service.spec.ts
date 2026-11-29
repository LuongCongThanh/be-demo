import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CartViewService } from '#src/modules/cart/application/cart-view.service.js';
import { CartService } from '#src/modules/cart/application/cart.service.js';
import { CartRepository } from '#src/modules/cart/application/ports/cart.repository.js';
import type { CatalogService } from '#src/modules/catalog/application/catalog.service.js';
import type { InventoryService } from '#src/modules/inventory/application/inventory.service.js';

class FakeCartRepository extends CartRepository {
  findById = vi.fn().mockResolvedValue({ id: 'cart', sessionId: null, status: 'ACTIVE', expiresAt: null });
  findActiveGuest = vi.fn();
  findActiveCustomer = vi.fn();
  createGuest = vi.fn();
  createCustomer = vi.fn();
  setExpiresAt = vi.fn();
  markMerged = vi.fn();
  lockCarts = vi.fn();
  listItems = vi.fn().mockResolvedValue([]);
  findItem = vi.fn();
  findItemByVariant = vi.fn();
  upsertItem = vi.fn();
  setItemQuantity = vi.fn();
  deleteItem = vi.fn();
}

function setup() {
  const carts = new FakeCartRepository();
  const catalog = { getVariantSummaries: vi.fn().mockResolvedValue([]) };
  const inventory = { getAvailability: vi.fn() };
  const transactionRunner: TransactionRunner = { run: (work) => work() };
  const view = new CartViewService(carts, catalog as unknown as CatalogService);
  const service = new CartService(
    carts,
    view,
    catalog as unknown as CatalogService,
    inventory as unknown as InventoryService,
    transactionRunner,
  );
  return { service, carts, catalog, inventory };
}

describe('CartService', () => {
  it('creates a guest cart without changing inventory', async () => {
    const { service, carts, inventory } = setup();
    carts.createGuest.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      sessionId: 'guest-session',
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60_000),
    });

    const result = await service.getGuestCart(undefined);

    expect(carts.createGuest).toHaveBeenCalledWith(expect.any(String), expect.any(Date));
    expect(inventory.getAvailability).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      id: '11111111-1111-4111-8111-111111111111',
      sessionId: 'guest-session',
      status: 'ACTIVE',
      items: [],
      subtotal: 0,
    });
    expect(result.expiresAt).toBeInstanceOf(Date);
  });

  it('rejects quantities above 10', async () => {
    const { service, carts, catalog, inventory } = setup();
    carts.findActiveGuest.mockResolvedValue({ id: '22222222-2222-4222-8222-222222222222' });
    catalog.getVariantSummaries.mockResolvedValue([
      { id: '33333333-3333-4333-8333-333333333333', status: 'ACTIVE', price: 100_000n },
    ]);
    inventory.getAvailability.mockResolvedValue([
      { variantId: '33333333-3333-4333-8333-333333333333', availableQuantity: 100 },
    ]);
    carts.findItemByVariant.mockResolvedValue({ quantity: 8 });

    await expect(service.addGuestItem('guest-session', '33333333-3333-4333-8333-333333333333', 3)).rejects.toThrow(
      ConflictError,
    );
  });

  it('returns not found when removing an item outside the cart', async () => {
    const { service, carts } = setup();
    carts.findActiveGuest.mockResolvedValue({ id: '22222222-2222-4222-8222-222222222222' });
    carts.deleteItem.mockResolvedValue(false);

    await expect(service.deleteGuestItem('guest-session', '44444444-4444-4444-8444-444444444444')).rejects.toThrow(
      NotFoundError,
    );
  });
});
