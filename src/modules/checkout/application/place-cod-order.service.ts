import { Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { IdempotencyStore, type IdempotencyJson } from '#src/infrastructure/idempotency/idempotency.port.js';
import { InventoryService } from '#src/modules/inventory/application/inventory.service.js';
import { VoucherService } from '#src/modules/voucher/application/voucher.service.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/application/checkout-calculator.service.js';
import { CheckoutQuoteRepository } from '#src/modules/checkout/application/ports/checkout-quote.repository.js';
import { OrderRepository } from '#src/modules/checkout/application/ports/order.repository.js';
import {
  buildOrderItems,
  newOrderNumber,
  normalizeIdempotencyKey,
  toOrderConfirmation,
} from '#src/modules/checkout/domain/checkout-input.js';
import { DEFAULT_COD_LIMIT, fingerprint } from '#src/modules/checkout/domain/checkout-pricing.js';
import { OrderStatus, PaymentMethod, type OrderConfirmation } from '#src/modules/checkout/domain/checkout.model.js';

const IDEMPOTENCY_SCOPE = 'checkout.place-order';

/**
 * Đặt đơn COD từ một Tính thử còn hạn, trong một giao dịch: khoá Tính thử → Biến thể → tồn kho → Voucher,
 * tính lại và so dấu vân tay (ADR-0013), tạo đơn, trừ tồn + hàng chờ xuất, ghi lượt dùng Voucher.
 * `Idempotency-Key` bắt buộc: cùng key cùng body trả lại đúng response đã lưu.
 */
@Injectable()
export class PlaceCodOrderService {
  constructor(
    private readonly calculator: CheckoutCalculatorService,
    private readonly quotes: CheckoutQuoteRepository,
    private readonly orders: OrderRepository,
    private readonly inventory: InventoryService,
    private readonly vouchers: VoucherService,
    private readonly idempotency: IdempotencyStore,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async placeCod(
    dto: { quoteId: string },
    idempotencyKey: string | undefined,
    userId?: string,
  ): Promise<OrderConfirmation> {
    const key = normalizeIdempotencyKey(idempotencyKey);
    const requestHash = fingerprint({ body: dto, userId: userId ?? null });
    const previous = await this.idempotency.find(IDEMPOTENCY_SCOPE, key);
    if (previous) return replay(previous.requestHash, requestHash, previous.response);

    return this.transactionRunner.run(async () => {
      if (!(await this.idempotency.start(IDEMPOTENCY_SCOPE, key, requestHash))) {
        // Request cùng key vừa commit trong lúc request này chờ: replay như khi `find` thấy từ đầu.
        const raced = await this.idempotency.find(IDEMPOTENCY_SCOPE, key);
        // Khoá bị xoá giữa `start` và `find` (rất hiếm): báo 409 như request đang xử lý để client thử lại.
        if (!raced) throw new ConflictError('A request with this Idempotency-Key is still processing');
        return replay(raced.requestHash, requestHash, raced.response);
      }

      const quote = await this.quotes.findById(dto.quoteId, { lockForUpdate: true });
      if (!quote) throw new NotFoundError('Checkout quote not found');
      if (quote.userId !== (userId ?? null)) {
        throw new ForbiddenError('Checkout quote belongs to a different buyer');
      }
      if (quote.expiresAt <= new Date()) {
        throw new ConflictError('Checkout quote expired; request a new quote');
      }

      const { input } = quote;
      const calculation = await this.calculator.calculate(input, userId, new Date(), 'placement');
      if (calculation.fingerprint !== quote.fingerprint) {
        throw new ConflictError('Price, stock, voucher, or shipping changed; request a new quote');
      }
      if (calculation.total <= 0) throw new ConflictError('Order total must be greater than zero');
      if (calculation.total > DEFAULT_COD_LIMIT) {
        throw new ConflictError(`COD is unavailable above ${DEFAULT_COD_LIMIT} VND`);
      }

      const order = await this.orders.create({
        orderNumber: newOrderNumber(),
        quoteId: quote.id,
        userId: quote.userId,
        status: OrderStatus.PLACED,
        paymentMethod: PaymentMethod.COD,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail ?? null,
        shippingProvinceCode: input.shippingProvinceCode,
        shippingWardCode: input.shippingWardCode,
        shippingAddress: input.shippingAddress,
        subtotal: BigInt(calculation.subtotal),
        discountAmount: BigInt(calculation.discount),
        shippingFee: BigInt(calculation.shippingFee),
        shippingFeeFallback: calculation.shippingFeeFallback,
        total: BigInt(calculation.total),
        totalWeightGrams: calculation.totalWeightGrams,
        items: buildOrderItems(calculation.lines, calculation.discount),
      });
      await this.inventory.commitStockForOrder(
        order.id,
        calculation.lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
      );
      if (calculation.voucher) {
        await this.vouchers.recordUsage(
          calculation.voucher.id,
          order.id,
          { phone: input.contactPhone, ...(quote.userId ? { userId: quote.userId } : {}) },
          calculation.discount,
        );
      }

      const response = toOrderConfirmation(order);
      await this.idempotency.complete(IDEMPOTENCY_SCOPE, key, 201, toJson(response));
      return response;
    });
  }
}

function replay(storedHash: string, requestHash: string, response: IdempotencyJson): OrderConfirmation {
  if (storedHash !== requestHash) {
    throw new ConflictError('Idempotency-Key was already used with a different request body');
  }
  if (!response) throw new ConflictError('A request with this Idempotency-Key is still processing');
  return response as unknown as OrderConfirmation;
}

/** Bản JSON thuần của response (Date thành chuỗi ISO) như cột JSON lưu. */
function toJson(value: OrderConfirmation): IdempotencyJson {
  return JSON.parse(JSON.stringify(value)) as IdempotencyJson;
}
