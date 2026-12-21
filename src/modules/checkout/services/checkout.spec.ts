import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError, InvalidInputError } from '#src/common/errors/business-errors.js';
import type { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { IdempotencyStore } from '#src/infrastructure/idempotency/idempotency.port.js';
import type { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/services/checkout-calculator.service.js';
import { CheckoutQuoteService } from '#src/modules/checkout/services/checkout-quote.service.js';
import { PlaceCodOrderService } from '#src/modules/checkout/services/place-cod-order.service.js';
import type { CheckoutQuoteRepository } from '#src/modules/checkout/services/contracts/checkout-quote.repository.js';
import type { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import type { CheckoutRequest } from '#src/modules/checkout/models/checkout-input.js';
import { fingerprint } from '#src/modules/checkout/models/checkout-pricing.js';
import type { NewCheckoutQuote } from '#src/modules/checkout/models/checkout.model.js';

const request: CheckoutRequest = {
  items: [{ variantId: 'variant-1', quantity: 2 }],
  contactName: 'Nguyen Van A',
  contactPhone: '0901234567',
  shippingProvinceCode: '79',
  shippingWardCode: '26734',
  shippingAddress: '123 Nguyen Hue',
};

const BUYER = 'customer-1';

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

describe('Checkout quote and COD placement', () => {
  const catalog = { getPurchasableVariants: vi.fn() };
  const inventory = { getAvailability: vi.fn(), commitStockForOrder: vi.fn() };
  const vouchers = { evaluate: vi.fn(), recordUsage: vi.fn() };
  const quotes = { create: vi.fn(), findById: vi.fn() };
  const orders = { create: vi.fn() };
  const idempotency = { find: vi.fn(), start: vi.fn(), complete: vi.fn() };
  const transactionRunner = { run: vi.fn(<T>(work: () => Promise<T>) => work()) };

  const calculator = new CheckoutCalculatorService(
    catalog as unknown as CatalogService,
    inventory as unknown as InventoryService,
    vouchers as unknown as VoucherService,
  );
  const quoteService = new CheckoutQuoteService(calculator, quotes as unknown as CheckoutQuoteRepository);
  const placeService = new PlaceCodOrderService(
    calculator,
    quotes as unknown as CheckoutQuoteRepository,
    orders as unknown as OrderRepository,
    inventory as unknown as InventoryService,
    vouchers as unknown as VoucherService,
    idempotency as unknown as IdempotencyStore,
    transactionRunner as unknown as TransactionRunner,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-22T12:00:00.000Z'));

    catalog.getPurchasableVariants.mockResolvedValue([variant]);
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 5, reservedQuantity: 1, availableQuantity: 4 }]);
    quotes.create.mockResolvedValue({ id: 'quote-1' });
    idempotency.find.mockResolvedValue(null);
    idempotency.start.mockResolvedValue(true);
    orders.create.mockResolvedValue({
      id: 'order-1',
      orderNumber: 'FS2611-7K3QZD',
      status: 'PLACED',
      paymentMethod: 'COD',
      subtotal: 200_000n,
      discountAmount: 0n,
      shippingFee: 30_000n,
      total: 230_000n,
      placedAt: new Date(),
    });
  });

  /** Tính thử rồi cho `findById` trả đúng Tính thử vừa lưu (như đọc lại từ DB). */
  async function storedQuote() {
    await quoteService.quote(request, BUYER);
    const saved = quotes.create.mock.calls[0][0] as NewCheckoutQuote;
    quotes.findById.mockResolvedValue({
      id: 'quote-1',
      userId: BUYER,
      input: saved.input,
      fingerprint: saved.fingerprint,
      expiresAt: saved.expiresAt,
    });
  }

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

  it('rejects a stale quote when the current sale price changes', async () => {
    await storedQuote();
    catalog.getPurchasableVariants.mockResolvedValue([{ ...variant, salePrice: 90_000n }]);

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-2', BUYER)).rejects.toThrow(ConflictError);
    expect(inventory.commitStockForOrder).not.toHaveBeenCalled();
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('BR-INV-06: keeps the quote valid when stock changes but still covers the order', async () => {
    await storedQuote();
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 3, reservedQuantity: 0, availableQuantity: 3 }]);

    const result = await placeService.placeCod({ quoteId: 'quote-1' }, 'key-stock-moved', BUYER);

    expect(result).toMatchObject({ id: 'order-1' });
    expect(inventory.commitStockForOrder).toHaveBeenCalledWith('order-1', [{ variantId: 'variant-1', quantity: 2 }]);
  });

  it('BR-INV-06: rejects placement with 409 when stock fell below the quoted quantity', async () => {
    await storedQuote();
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 1, reservedQuantity: 0, availableQuantity: 1 }]);

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-stock-short', BUYER)).rejects.toThrow(ConflictError);
    expect(inventory.commitStockForOrder).not.toHaveBeenCalled();
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('gives the same fingerprint for the same quote whatever the stock level', async () => {
    const first = await calculator.calculate(request, BUYER, new Date(), 'quote');
    inventory.getAvailability.mockResolvedValue([{ variantId: 'variant-1', quantity: 9, reservedQuantity: 2, availableQuantity: 7 }]);

    const second = await calculator.calculate(request, BUYER, new Date(), 'quote');

    expect(second.fingerprint).toBe(first.fingerprint);
    expect(second.lines[0]?.availableQuantity).toBe(7);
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
    const saved = quotes.create.mock.calls[0][0] as NewCheckoutQuote;
    quotes.findById.mockResolvedValue({
      id: 'quote-1',
      userId: BUYER,
      input: saved.input,
      fingerprint: saved.fingerprint,
      expiresAt: saved.expiresAt,
    });

    await placeService.placeCod({ quoteId: 'quote-1' }, 'key-buyer', BUYER);

    expect(orders.create.mock.calls[0][0]).toMatchObject({ userId: BUYER });
    expect(vouchers.recordUsage).toHaveBeenCalledWith('voucher-1', 'order-1', { phone: request.contactPhone, userId: BUYER }, expect.anything());
  });

  it('BR-ORD-12: a quote of another account cannot be placed', async () => {
    await storedQuote();

    await expect(placeService.placeCod({ quoteId: 'quote-1' }, 'key-other', 'customer-2')).rejects.toThrow(ForbiddenError);
  });
});
