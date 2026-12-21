import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CartViewService } from '#src/modules/cart/services/cart-view.service.js';
import { CartService } from '#src/modules/cart/services/cart.service.js';
import { CartRepository } from '#src/modules/cart/services/contracts/cart.repository.js';
import type { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';

const CUSTOMER = '11111111-1111-4111-8111-111111111111';
const CART = '22222222-2222-4222-8222-222222222222';
const VARIANT = '33333333-3333-4333-8333-333333333333';

class FakeCartRepository extends CartRepository {
  findById = vi.fn().mockResolvedValue({ id: CART, status: 'ACTIVE' });
  findActiveCustomer = vi.fn().mockResolvedValue({ id: CART, status: 'ACTIVE' });
  createCustomer = vi.fn();
  lockCarts = vi.fn();
  markCheckedOut = vi.fn();
  listItems = vi.fn().mockResolvedValue([]);
  findItem = vi.fn();
  findItemByVariant = vi.fn();
  upsertItem = vi.fn();
  setItemQuantity = vi.fn();
  deleteItem = vi.fn();
}

function setup() {
  const carts = new FakeCartRepository();
  const catalog = {
    assertVariantSellable: vi.fn().mockResolvedValue(undefined),
    getVariantSummaries: vi.fn().mockResolvedValue([{ id: VARIANT, status: 'ACTIVE', price: 100_000n }]),
  };
  const inventory = { getAvailability: vi.fn().mockResolvedValue([{ variantId: VARIANT, availableQuantity: 100 }]) };
  const transactionRunner: TransactionRunner = { run: (work) => work() };
  const view = new CartViewService(carts, catalog as unknown as CatalogService);
  const service = new CartService(carts, view, catalog as unknown as CatalogService, inventory as unknown as InventoryService, transactionRunner);
  return { service, carts, catalog, inventory };
}

describe('CartService', () => {
  it('BR-CRT-01: creates the Customer cart on first read, without changing inventory', async () => {
    const { service, carts, inventory } = setup();
    carts.findActiveCustomer.mockResolvedValue(null);
    carts.createCustomer.mockResolvedValue({ id: CART, status: 'ACTIVE' });

    const result = await service.getCustomerCart(CUSTOMER);

    expect(carts.createCustomer).toHaveBeenCalledWith(CUSTOMER);
    expect(inventory.getAvailability).not.toHaveBeenCalled();
    expect(result).toEqual({ id: CART, status: 'ACTIVE', items: [], subtotal: 0 });
  });

  it('rejects quantities above 10', async () => {
    const { service, carts } = setup();
    carts.findItemByVariant.mockResolvedValue({ quantity: 8 });

    await expect(service.addCustomerItem(CUSTOMER, VARIANT, 3)).rejects.toThrow(ConflictError);
  });

  it('BR-CAT-07: adding a Variant that is not purchasable answers not found and writes nothing [TC-CART-010]', async () => {
    const { service, carts, catalog } = setup();
    catalog.assertVariantSellable.mockRejectedValue(new NotFoundError('Active variant not found'));

    await expect(service.addCustomerItem(CUSTOMER, VARIANT, 1)).rejects.toThrow(NotFoundError);

    expect(catalog.assertVariantSellable).toHaveBeenCalledWith(VARIANT);
    expect(carts.upsertItem).not.toHaveBeenCalled();
  });

  it('returns not found when removing an item outside the cart', async () => {
    const { service, carts } = setup();
    carts.deleteItem.mockResolvedValue(false);

    await expect(service.deleteCustomerItem(CUSTOMER, '44444444-4444-4444-8444-444444444444')).rejects.toThrow(NotFoundError);
  });

  describe('checkOutActiveCart (ADR 0009)', () => {
    it("locks the buyer's ACTIVE cart, then marks it CHECKED_OUT [TC-CART-011]", async () => {
      const { service, carts } = setup();

      await service.checkOutActiveCart(CUSTOMER);

      expect(carts.findActiveCustomer).toHaveBeenCalledWith(CUSTOMER);
      expect(carts.lockCarts).toHaveBeenCalledWith([CART]);
      expect(carts.markCheckedOut).toHaveBeenCalledWith(CART);
      expect(carts.lockCarts.mock.invocationCallOrder[0]).toBeLessThan(carts.markCheckedOut.mock.invocationCallOrder[0]);
    });

    it('a buyer without an ACTIVE cart: nothing is locked or written [TC-CART-012]', async () => {
      const { service, carts } = setup();
      carts.findActiveCustomer.mockResolvedValue(null);

      await service.checkOutActiveCart(CUSTOMER);

      expect(carts.lockCarts).not.toHaveBeenCalled();
      expect(carts.markCheckedOut).not.toHaveBeenCalled();
      expect(carts.createCustomer).not.toHaveBeenCalled();
    });

    it('a cart closed by another placement while waiting for the lock is left as it is [TC-CART-013]', async () => {
      const { service, carts } = setup();
      carts.findById.mockResolvedValue({ id: CART, status: 'CHECKED_OUT' });

      await service.checkOutActiveCart(CUSTOMER);

      expect(carts.lockCarts).toHaveBeenCalledWith([CART]);
      expect(carts.markCheckedOut).not.toHaveBeenCalled();
    });
  });
});
