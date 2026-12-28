import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { IdempotencyStore } from '#src/infrastructure/idempotency/idempotency.port.js';
import type { CartService } from '#src/modules/cart/services/cart.service.js';
import type { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import type { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import type { PaymentService } from '#src/modules/payment/services/payment.service.js';
import type { CheckoutSettings } from '#src/modules/checkout/services/contracts/checkout-settings.port.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/services/checkout-calculator.service.js';
import { CheckoutQuoteService } from '#src/modules/checkout/services/checkout-quote.service.js';
import { PlaceCodOrderService } from '#src/modules/checkout/services/place-cod-order.service.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import type { CheckoutQuoteRepository } from '#src/modules/checkout/services/contracts/checkout-quote.repository.js';
import type { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import type { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import type { CheckoutRequest } from '#src/modules/checkout/models/checkout-input.js';
import { fingerprint } from '#src/modules/checkout/models/checkout-pricing.js';
import type { CheckoutQuote, NewCheckoutQuote } from '#src/modules/checkout/models/checkout.model.js';
import type { NewOrderFlag } from '#src/modules/checkout/models/order-flag.model.js';

const request: CheckoutRequest = {
  items: [{ variantId: 'variant-1', quantity: 2 }],
  contactName: 'Nguyen Van A',
  contactPhone: '0901234567',
  shippingProvinceCode: '79',
  shippingWardCode: '26740',
  shippingAddress: '123 Nguyen Hue',
};

const BUYER = 'customer-1';

function placedOrder(orderNumber: string) {
  return {
    id: 'order-1',
    orderNumber,
    status: 'PLACED',
    paymentMethod: 'COD',
    subtotal: 200_000n,
    discountAmount: 0n,
    shippingFee: 30_000n,
    total: 230_000n,
    placedAt: new Date(),
  };
}

const variant = {
  id: 'variant-1',
  sku: 'TEE-WHT-M',
  productName: 'Basic Tee',
  sizeName: 'M',
  colorName: 'White',
  weightGrams: 200,
  price: 100_000n,
  salePrice: null as bigint | null,
};

class FakeFlags extends OrderFlagRepository {
  flags: NewOrderFlag[] = [];

  add(flag: NewOrderFlag): Promise<void> {
    this.flags.push(flag);
    return Promise.resolve();
  }

  hasOpen(orderId: string, type: string): Promise<boolean> {
    return Promise.resolve(this.flags.some((flag) => flag.orderId === orderId && flag.type === type));
  }

  countOpenByWard(): Promise<Map<string, number>> {
    return Promise.resolve(new Map());
  }
}

/** Tính thử vừa lưu, như đọc lại từ DB. */
function asStored(saved: NewCheckoutQuote): CheckoutQuote {
  const { userId, input, lines, fingerprint: print, expiresAt } = saved;
  return { id: 'quote-1', userId, input, lines, subtotal: Number(saved.subtotal), discount: Number(saved.discount), fingerprint: print, expiresAt };
}

describe('Checkout quote and COD placement', () => {
  const catalog = { getPurchasableVariants: vi.fn() };
  const inventory = { getAvailability: vi.fn(), commitStockForOrder: vi.fn() };
  const vouchers = { evaluate: vi.fn(), recordUsage: vi.fn() };
  const quotes = { create: vi.fn(), findById: vi.fn() };
  const orders = { create: vi.fn() };
  const orderNumbers = { next: vi.fn() };
  const idempotency = { find: vi.fn(), start: vi.fn(), complete: vi.fn() };
  const cart = { checkOutOrderedItems: vi.fn() };
  const payments = { createCodReceivable: vi.fn() };
  const fulfillment = { assertDeliveryArea: vi.fn(), quoteShippingFee: vi.fn() };
  const flags = new FakeFlags();
  /** GHN không trả phí: `fulfillment` trả đúng Phí ship dự phòng nó nhận. */
  const ghnDown = ({ fallbackFee }: { fallbackFee: number }) => Promise.resolve({ fee: fallbackFee, isFallback: true });
  const transactionRunner = { run: vi.fn(<T>(work: () => Promise<T>) => work()) };
  /** Cấu hình vận hành (Ticket 89 AC11); mặc định đúng hằng số trước Ticket 89. */
  const DEFAULT_SETTINGS = { shippingFallbackFee: 30_000, freeShippingThreshold: 500_000, codMaxOrderTotal: 10_000_000 };
  const settings = { getOperationalSettings: vi.fn() };

  const calculator = new CheckoutCalculatorService(
    catalog as unknown as CatalogService,
    inventory as unknown as InventoryService,
    vouchers as unknown as VoucherService,
    settings as unknown as CheckoutSettings,
    fulfillment as unknown as FulfillmentService,
  );
  const clock = new FakeClock();
  const quoteService = new CheckoutQuoteService(
    fulfillment as unknown as FulfillmentService,
    calculator,
    quotes as unknown as CheckoutQuoteRepository,
    clock,
  );
  const placeService = new PlaceCodOrderService(
    calculator,
    quotes as unknown as CheckoutQuoteRepository,
    orders as unknown as OrderRepository,
    orderNumbers as unknown as OrderNumberGenerator,
    inventory as unknown as InventoryService,
    vouchers as unknown as VoucherService,
    cart as unknown as CartService,
    idempotency as unknown as IdempotencyStore,
    payments as unknown as PaymentService,
    flags,
    transactionRunner as unknown as TransactionRunner,
    clock,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    settings.getOperationalSettings.mockResolvedValue(DEFAULT_SETTINGS);
    fulfillment.assertDeliveryArea.mockResolvedValue(undefined);
    fulfillment.quoteShippingFee.mockImplementation(ghnDown);
    flags.flags = [];
    clock.set(new Date('2026-11-22T12:00:00.000Z'));

    catalog.getPurchasableVariants.mockResolvedValue([variant]);
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 5, availableQuantity: 4 }]);
    quotes.create.mockResolvedValue({ id: 'quote-1' });
    idempotency.find.mockResolvedValue(null);
    idempotency.start.mockResolvedValue(true);
    orderNumbers.next.mockReset().mockReturnValueOnce('FS2611-AAAAAA').mockReturnValueOnce('FS2611-BBBBBB').mockReturnValueOnce('FS2611-CCCCCC');
    orders.create.mockResolvedValue({ kind: 'created', order: placedOrder('FS2611-7K3QZD') });
  });

  /** Tính thử rồi cho `findById` trả đúng Tính thử vừa lưu (như đọc lại từ DB). */
  async function storedQuote() {
    await quoteService.quote(request, BUYER);
    quotes.findById.mockResolvedValue(asStored(quotes.create.mock.calls[0][0] as NewCheckoutQuote));
  }

  it('BR-ORD-04: a quote checks the trimmed delivery codes and stores nothing when they are refused', async () => {
    fulfillment.assertDeliveryArea.mockRejectedValue(new InvalidInputError('Ward is not valid', { code: 'invalid_ward' }));

    await expect(quoteService.quote({ ...request, shippingWardCode: ' 26740 ' }, BUYER)).rejects.toMatchObject({ code: 'invalid_ward' });

    expect(fulfillment.assertDeliveryArea).toHaveBeenCalledWith({ provinceCode: '79', wardCode: '26740' });
    expect(quotes.create).not.toHaveBeenCalled();
  });

  describe('Ticket 89 AC11: checkout reads the operational settings', () => {
    it('a quote uses the configured fallback fee, free shipping threshold and COD limit', async () => {
      settings.getOperationalSettings.mockResolvedValue({ shippingFallbackFee: 45_000, freeShippingThreshold: 1_000_000, codMaxOrderTotal: 200_000 });
      const paid = await quoteService.quote(request, BUYER);
      expect(paid.calculation).toMatchObject({ subtotal: 200_000, shippingFee: 45_000, total: 245_000, codLimit: 200_000 });

      settings.getOperationalSettings.mockResolvedValue({ shippingFallbackFee: 45_000, freeShippingThreshold: 150_000, codMaxOrderTotal: 200_000 });
      const free = await quoteService.quote(request, BUYER);
      expect(free.calculation).toMatchObject({ shippingFee: 0, total: 200_000 });
    });

    it.each([
      ['fallback fee', { shippingFallbackFee: 35_000 }],
      ['COD limit', { codMaxOrderTotal: 9_000_000 }],
    ])('a quote made before the %s changed cannot be placed: 409, request a new quote', async (_name, change) => {
      await storedQuote();
      settings.getOperationalSettings.mockResolvedValue({ ...DEFAULT_SETTINGS, ...change });

      await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-1', BUYER)).rejects.toThrow(/request a new quote/);
      expect(orders.create).not.toHaveBeenCalled();
    });

    it('COD above the configured limit is refused at placement', async () => {
      settings.getOperationalSettings.mockResolvedValue({ ...DEFAULT_SETTINGS, codMaxOrderTotal: 100_000 });
      await storedQuote();

      await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-1', BUYER)).rejects.toThrow('COD is unavailable above 100000 VND');
      expect(orders.create).not.toHaveBeenCalled();
    });
  });

  it('quotes the effective price and available stock for fifteen minutes without reserving inventory', async () => {
    catalog.getPurchasableVariants.mockResolvedValue([{ ...variant, salePrice: 80_000n }]);

    const result = await quoteService.quote(request, BUYER);

    expect(result.calculation.lines[0]).toMatchObject({
      listPrice: 100_000,
      unitPrice: 80_000,
      availableQuantity: 4,
      lineTotal: 160_000,
    });
    expect(result.calculation.shippingFee).toBe(30_000);
    expect(result.expiresAt.toISOString()).toBe('2026-11-22T12:15:00.000Z');
    expect(quotes.create).toHaveBeenCalledOnce();
    expect(inventory.commitStockForOrder).not.toHaveBeenCalled();
  });

  it('TC-CLOCK-006: a quote expires 15 minutes after the clock time; placement passes 1 ms before, fails at and after expiry', async () => {
    await storedQuote();
    const expiry = 'Checkout quote expired; request a new quote';

    clock.set(new Date('2026-11-22T12:15:00.001Z'));
    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-after', BUYER)).rejects.toThrow(expiry);
    clock.set(new Date('2026-11-22T12:15:00.000Z'));
    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-at', BUYER)).rejects.toThrow(expiry);
    expect(orders.create).not.toHaveBeenCalled();

    clock.set(new Date('2026-11-22T12:14:59.999Z'));
    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-before', BUYER)).resolves.toMatchObject({ id: 'order-1' });
    expect(orders.create).toHaveBeenCalledOnce();
  });

  it('rejects quote totals that cannot be represented exactly in the numeric API contract', async () => {
    catalog.getPurchasableVariants.mockResolvedValue([{ ...variant, price: BigInt(Number.MAX_SAFE_INTEGER) }]);

    await expect(quoteService.quote(request, BUYER)).rejects.toThrow(InvalidInputError);
    expect(quotes.create).not.toHaveBeenCalled();
  });

  it('rejects shipment weights that exceed the database integer range', async () => {
    catalog.getPurchasableVariants.mockResolvedValue([{ ...variant, weightGrams: 2_147_483_647 }]);

    await expect(quoteService.quote(request, BUYER)).rejects.toThrow(InvalidInputError);
    expect(quotes.create).not.toHaveBeenCalled();
  });

  it('places a COD order and decrements stock in the same transaction', async () => {
    await storedQuote();

    const result = await placeService.placeCod({ quoteId: 'quote-1' }, 'key-1', BUYER);

    expect(result).toMatchObject({ id: 'order-1', paymentMethod: 'COD', total: 230_000 });
    expect(inventory.commitStockForOrder).toHaveBeenCalledWith('order-1', [{ variantId: 'variant-1', quantity: 2 }]);
    expect(orders.create).toHaveBeenCalledOnce();
    expect(idempotency.complete).toHaveBeenCalledOnce();
  });

  it('T2, BR-SHP-07: placing a COD order creates its COD receivable once, with the order id and total, inside the placement transaction', async () => {
    await storedQuote();

    await placeService.placeCod({ quoteId: 'quote-1' }, 'key-cod', BUYER);

    expect(payments.createCodReceivable).toHaveBeenCalledExactlyOnceWith({ id: 'order-1', total: 230_000n });
    const created = payments.createCodReceivable.mock.invocationCallOrder[0];
    expect(created).toBeGreaterThan(inventory.commitStockForOrder.mock.invocationCallOrder[0]);
    expect(created).toBeLessThan(idempotency.complete.mock.invocationCallOrder[0]);
    expect(transactionRunner.run).toHaveBeenCalledOnce();
  });

  it('T2: a refused placement (stale quote) creates no COD receivable', async () => {
    await storedQuote();
    catalog.getPurchasableVariants.mockResolvedValue([{ ...variant, salePrice: 90_000n }]);

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-cod-stale', BUYER)).rejects.toThrow(ConflictError);
    expect(payments.createCodReceivable).not.toHaveBeenCalled();
  });

  it('rejects a stale quote when the current sale price changes', async () => {
    await storedQuote();
    catalog.getPurchasableVariants.mockResolvedValue([{ ...variant, salePrice: 90_000n }]);

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-2', BUYER)).rejects.toThrow(ConflictError);
    expect(inventory.commitStockForOrder).not.toHaveBeenCalled();
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('BR-INV-06: keeps the quote valid when stock changes but still covers the order', async () => {
    await storedQuote();
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 3, availableQuantity: 3 }]);

    const result = await placeService.placeCod({ quoteId: 'quote-1' }, 'key-stock-moved', BUYER);

    expect(result).toMatchObject({ id: 'order-1' });
    expect(inventory.commitStockForOrder).toHaveBeenCalledWith('order-1', [{ variantId: 'variant-1', quantity: 2 }]);
  });

  it('BR-INV-06: rejects placement with 409 when stock fell below the quoted quantity', async () => {
    await storedQuote();
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 1, availableQuantity: 1 }]);

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-stock-short', BUYER)).rejects.toThrow(ConflictError);
    expect(inventory.commitStockForOrder).not.toHaveBeenCalled();
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('gives the same fingerprint for the same quote whatever the stock level', async () => {
    const first = await calculator.calculate(request, BUYER, new Date(), 'quote');
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 9, availableQuantity: 7 }]);

    const second = await calculator.calculate(request, BUYER, new Date(), 'quote');

    expect(second.fingerprint).toBe(first.fingerprint);
    expect(second.lines[0]?.availableQuantity).toBe(7);
  });

  it('BR-ORD-07 AC07: the quote fingerprint is the one computed before Ticket 88 and a line carries no reserved count', async () => {
    // Recorded from the calculator before Ticket 88 removed the reserved count, for this request (with the ward code used then) and stock.
    const result = await calculator.calculate({ ...request, shippingWardCode: '26734' }, BUYER, new Date(), 'quote');

    expect(result.fingerprint).toBe('9f7a0f191097d37bc42c9ba60f55103d8f85270f7222c7c2548b0abfd7e0f8e8');
    expect(result.lines[0]).not.toHaveProperty('reservedQuantity');
    expect(result.lines[0]).toMatchObject({ variantId: 'variant-1', quantity: 2, availableQuantity: 4 });
  });

  describe('Ticket 130: live GHN shipping fee', () => {
    const ghnFee = (fee: number) => fulfillment.quoteShippingFee.mockResolvedValue({ fee, isFallback: false });

    it('BR-SHP-01: the quote charges the GHN fee for the ward, the address and weight times quantity', async () => {
      ghnFee(41_500);

      const { calculation } = await quoteService.quote(request, BUYER);

      expect(calculation).toMatchObject({ shippingFee: 41_500, shippingFeeFallback: false, total: 241_500, totalWeightGrams: 400 });
      expect(fulfillment.quoteShippingFee).toHaveBeenCalledExactlyOnceWith({
        wardCode: '26740',
        address: '123 Nguyen Hue',
        weightGrams: 400,
        fallbackFee: 30_000,
      });
    });

    it('BR-SHP-02: an order placed with the fallback fee gets one flag, after the order and before the transaction ends', async () => {
      await storedQuote();

      await placeService.placeCod({ quoteId: 'quote-1' }, 'key-fallback', BUYER);

      expect(orders.create.mock.calls[0][0]).toMatchObject({ shippingFee: 30_000n, shippingFeeFallback: true });
      expect(flags.flags).toEqual([{ orderId: 'order-1', type: 'SHIPPING_FEE_FALLBACK', details: { shippingFee: 30_000 } }]);
    });

    it('BR-SHP-02: an order placed with the GHN fee gets no flag', async () => {
      ghnFee(41_500);
      await storedQuote();

      await placeService.placeCod({ quoteId: 'quote-1' }, 'key-live', BUYER);

      expect(orders.create.mock.calls[0][0]).toMatchObject({ shippingFee: 41_500n, shippingFeeFallback: false });
      expect(flags.flags).toEqual([]);
    });

    it('BR-SHP-03: an order at the threshold after the voucher ships free: GHN is not asked, no fallback, no flag', async () => {
      catalog.getPurchasableVariants.mockResolvedValue([{ ...variant, price: 260_000n }]);
      vouchers.evaluate.mockResolvedValue({ id: 'voucher-1', code: 'SALE20', type: 'FIXED', value: 20_000, maxDiscount: null, minSubtotal: 0 });
      const { calculation } = await quoteService.quote({ ...request, voucherCode: 'SALE20' }, BUYER);
      quotes.findById.mockResolvedValue(asStored(quotes.create.mock.calls[0][0] as NewCheckoutQuote));

      await placeService.placeCod({ quoteId: 'quote-1' }, 'key-free', BUYER);

      expect(calculation).toMatchObject({ subtotal: 520_000, discount: 20_000, shippingFee: 0, shippingFeeFallback: false });
      expect(orders.create.mock.calls[0][0]).toMatchObject({ shippingFee: 0n, shippingFeeFallback: false });
      expect(fulfillment.quoteShippingFee).not.toHaveBeenCalled();
      expect(flags.flags).toEqual([]);
    });

    it('BR-ORD-07: placement asks GHN again before it opens the transaction', async () => {
      ghnFee(41_500);
      await storedQuote();

      await placeService.placeCod({ quoteId: 'quote-1' }, 'key-order', BUYER);

      expect(fulfillment.quoteShippingFee).toHaveBeenCalledTimes(2);
      expect(fulfillment.quoteShippingFee.mock.calls[1]).toEqual(fulfillment.quoteShippingFee.mock.calls[0]);
      expect(fulfillment.quoteShippingFee.mock.invocationCallOrder[1]).toBeLessThan(transactionRunner.run.mock.invocationCallOrder[0]);
    });

    it.each([
      ['GHN changed the fee', { fee: 45_000, isFallback: false }],
      ['GHN stopped answering', { fee: 30_000, isFallback: true }],
      ['only the source of the same amount changed', { fee: 41_500, isFallback: true }],
    ])('BR-ORD-07: %s after the quote: 409, request a new quote, nothing written', async (_case, now) => {
      ghnFee(41_500);
      await storedQuote();
      fulfillment.quoteShippingFee.mockResolvedValue(now);

      await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-moved', BUYER)).rejects.toThrow(/request a new quote/);

      expect(orders.create).not.toHaveBeenCalled();
      expect(inventory.commitStockForOrder).not.toHaveBeenCalled();
      expect(flags.flags).toEqual([]);
    });

    it.each([
      ['missing', () => quotes.findById.mockResolvedValue(null), BUYER, 'Checkout quote not found'],
      ['of another account', () => undefined, 'customer-2', 'different buyer'],
      ['expired', () => clock.advance(15 * 60_000), BUYER, 'Checkout quote expired'],
    ])('BR-ORD-07: a quote that is %s is refused without asking GHN', async (_case, arrange, buyer, message) => {
      await storedQuote();
      arrange();
      fulfillment.quoteShippingFee.mockClear();

      await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-refused', buyer)).rejects.toThrow(message);

      expect(fulfillment.quoteShippingFee).not.toHaveBeenCalled();
    });
  });

  it('replays a successful request for the same key and body, and rejects a different body', async () => {
    const response = {
      id: 'order-1',
      orderNumber: 'FS2611-7K3QZD',
      status: 'PLACED',
      paymentMethod: 'COD',
      subtotal: 200_000,
      discount: 0,
      shippingFee: 30_000,
      total: 230_000,
      placedAt: new Date(),
    };
    idempotency.find.mockResolvedValue({
      requestHash: fingerprint({ body: { quoteId: 'quote-1' }, userId: BUYER }),
      responseStatus: 201,
      response,
    });

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-3', BUYER)).resolves.toEqual(response);
    await expect(placeService.placeCod({ quoteId: 'quote-2' }, 'key-3', BUYER)).rejects.toThrow(ConflictError);
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('BR-ORD-12: the new order and its voucher usage carry the buyer account [TC-CHK-004]', async () => {
    vouchers.evaluate.mockResolvedValue({ id: 'voucher-1', code: 'SALE20', type: 'FIXED', value: 20_000, maxDiscount: null, minSubtotal: 0 });
    await quoteService.quote({ ...request, voucherCode: 'SALE20' }, BUYER);
    expect(quotes.create.mock.calls[0][0]).toMatchObject({ userId: BUYER });
    quotes.findById.mockResolvedValue(asStored(quotes.create.mock.calls[0][0] as NewCheckoutQuote));

    await placeService.placeCod({ quoteId: 'quote-1' }, 'key-buyer', BUYER);

    expect(orders.create.mock.calls[0][0]).toMatchObject({ userId: BUYER });
    expect(vouchers.recordUsage).toHaveBeenCalledWith('voucher-1', 'order-1', { phone: request.contactPhone, userId: BUYER }, expect.anything());
  });

  it('BR-ORD-12: a quote of another account cannot be placed', async () => {
    await storedQuote();

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-other', 'customer-2')).rejects.toThrow(ForbiddenError);
  });

  it('ADR 0009: placement removes the quoted lines from the cart after the quote lock and before the order is written [TC-CHK-008]', async () => {
    await storedQuote();

    await placeService.placeCod({ quoteId: 'quote-1' }, 'key-cart', BUYER);

    expect(cart.checkOutOrderedItems).toHaveBeenCalledWith(BUYER, [{ variantId: 'variant-1', quantity: 2 }]);
    const removed = cart.checkOutOrderedItems.mock.invocationCallOrder[0];
    expect(quotes.findById.mock.invocationCallOrder[0]).toBeLessThan(removed);
    expect(removed).toBeLessThan(orders.create.mock.invocationCallOrder[0]);
  });

  describe('BR-ORD-03: order number retry', () => {
    const duplicate = { kind: 'duplicate-order-number' };

    it('BR-ORD-03: one duplicate order number: generates a second number and returns that order [TC-ORDNO-001]', async () => {
      await storedQuote();
      orders.create.mockResolvedValueOnce(duplicate).mockResolvedValueOnce({ kind: 'created', order: placedOrder('FS2611-BBBBBB') });

      const placed = await placeService.placeCod({ quoteId: 'quote-1' }, 'key-retry', BUYER);

      expect(orderNumbers.next).toHaveBeenCalledTimes(2);
      expect(orders.create.mock.calls.map(([order]) => (order as { orderNumber: string }).orderNumber)).toEqual(['FS2611-AAAAAA', 'FS2611-BBBBBB']);
      expect(placed.orderNumber).toBe('FS2611-BBBBBB');
      expect(inventory.commitStockForOrder).toHaveBeenCalledTimes(1);
      expect(idempotency.complete).toHaveBeenCalledTimes(1);
    });

    it('BR-ORD-03: three duplicates: an error, no stock, voucher or idempotency write [TC-ORDNO-002]', async () => {
      await storedQuote();
      orders.create.mockResolvedValue(duplicate);

      await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-exhausted', BUYER)).rejects.toThrow('No unique order number after 3 attempts');

      expect(orders.create).toHaveBeenCalledTimes(3);
      expect(inventory.commitStockForOrder).not.toHaveBeenCalled();
      expect(vouchers.recordUsage).not.toHaveBeenCalled();
      expect(idempotency.complete).not.toHaveBeenCalled();
    });

    it('BR-ORD-03: duplicate quote_id: 409 without a retry [TC-ORDNO-003]', async () => {
      await storedQuote();
      orders.create.mockRejectedValue(new ConflictError('Checkout quote has already been used'));

      await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-quote', BUYER)).rejects.toThrow(ConflictError);

      expect(orderNumbers.next).toHaveBeenCalledTimes(1);
    });
  });
});
