import { Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError } from '#src/common/errors/business-errors.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { IdempotencyStore, type IdempotencyJson } from '#src/infrastructure/idempotency/idempotency.port.js';
import { CartService } from '#src/modules/cart/services/cart.service.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/services/checkout-calculator.service.js';
import { CheckoutQuoteRepository } from '#src/modules/checkout/services/contracts/checkout-quote.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import { OrderRepository } from '#src/modules/checkout/services/contracts/order.repository.js';
import {
  MAX_ORDER_NUMBER_ATTEMPTS,
  buildOrderItems,
  normalizeIdempotencyKey,
  toOrderConfirmation,
} from '#src/modules/checkout/models/checkout-input.js';
import { fingerprint } from '#src/modules/checkout/models/checkout-pricing.js';
import {
  OrderStatus,
  PaymentMethod,
  type CheckoutQuote,
  type NewOrder,
  type OrderConfirmation,
  type PlacedOrder,
} from '#src/modules/checkout/models/checkout.model.js';
import { OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

const IDEMPOTENCY_SCOPE = 'checkout.place-order';

/**
 * Đặt đơn COD từ một Tính thử còn hạn: hỏi lại Phí ship (GHN, ngoài giao dịch), rồi trong một giao dịch: khoá Tính thử →
 * giỏ (bỏ dòng đã đặt, ADR 0009) → Biến thể → tồn kho → Voucher, tính lại và so dấu vân tay (ADR-0013), tạo đơn, trừ tồn +
 * hàng chờ xuất, ghi lượt dùng Voucher, tạo Khoản thu COD `PENDING` bằng Tổng tiền đơn (T2), gắn Cờ khi dùng Phí ship dự
 * phòng (BR-SHP-02).
 * `Idempotency-Key` bắt buộc: cùng key cùng body trả lại đúng response đã lưu.
 */
@Injectable()
export class PlaceCodOrderService {
  constructor(
    private readonly calculator: CheckoutCalculatorService,
    private readonly quotes: CheckoutQuoteRepository,
    private readonly orders: OrderRepository,
    private readonly orderNumbers: OrderNumberGenerator,
    private readonly inventory: InventoryService,
    private readonly vouchers: VoucherService,
    private readonly cart: CartService,
    private readonly idempotency: IdempotencyStore,
    private readonly payments: PaymentService,
    private readonly flags: OrderFlagRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async placeCod(dto: { quoteId: string }, idempotencyKey: string | undefined, userId: string): Promise<OrderConfirmation> {
    const key = normalizeIdempotencyKey(idempotencyKey);
    const requestHash = fingerprint({ body: dto, userId });
    const previous = await this.idempotency.find(IDEMPOTENCY_SCOPE, key);
    if (previous) return replay(previous.requestHash, requestHash, previous.response);

    const confirmed = await this.findUsableQuote(dto.quoteId, userId);
    const placementShipping = await this.calculator.quoteShipping(confirmed.input, confirmed);

    return this.transactionRunner.run(async () => {
      if (!(await this.idempotency.start(IDEMPOTENCY_SCOPE, key, requestHash))) {
        // Request cùng key vừa commit trong lúc request này chờ: replay như khi `find` thấy từ đầu.
        const raced = await this.idempotency.find(IDEMPOTENCY_SCOPE, key);
        // Khoá bị xoá giữa `start` và `find` (rất hiếm): báo 409 như request đang xử lý để client thử lại.
        if (!raced) throw new ConflictError('A request with this Idempotency-Key is still processing');
        return replay(raced.requestHash, requestHash, raced.response);
      }

      const quote = await this.findUsableQuote(dto.quoteId, userId, { lockForUpdate: true });
      const { input } = quote;
      // Khoá giỏ ngay sau Tính thử: thao tác sửa giỏ cùng lúc chờ đơn này; giỏ chỉ đóng khi hết dòng.
      await this.cart.checkOutOrderedItems(userId, input.items);
      const calculation = await this.calculator.calculate(input, userId, this.clock.now(), { placementShipping });
      if (calculation.fingerprint !== quote.fingerprint) {
        throw new ConflictError('Price, stock, voucher, or shipping changed; request a new quote');
      }
      if (calculation.total <= 0) throw new ConflictError('Order total must be greater than zero');
      if (calculation.total > calculation.codLimit) {
        throw new ConflictError(`COD is unavailable above ${calculation.codLimit} VND`);
      }

      const order = await this.createOrder({
        quoteId: quote.id,
        userId,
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
        await this.vouchers.recordUsage(calculation.voucher.id, order.id, { phone: input.contactPhone, userId }, calculation.discount);
      }
      await this.payments.createCodReceivable({ id: order.id, total: order.total });
      if (calculation.shippingFeeFallback) {
        const details = { shippingFee: calculation.shippingFee };
        await this.flags.add({ orderId: order.id, type: OrderFlagType.SHIPPING_FEE_FALLBACK, details });
      }

      const response = toOrderConfirmation(order);
      await this.idempotency.complete(IDEMPOTENCY_SCOPE, key, 201, toJson(response));
      return response;
    });
  }

  /** Tính thử của đúng người đặt và còn hạn; kiểm trước khi hỏi GHN và kiểm lại dưới khoá dòng. */
  private async findUsableQuote(quoteId: string, userId: string, options?: { lockForUpdate: boolean }): Promise<CheckoutQuote> {
    const quote = await this.quotes.findById(quoteId, options);
    if (!quote) throw new NotFoundError('Checkout quote not found');
    if (quote.userId !== userId) throw new ForbiddenError('Checkout quote belongs to a different buyer');
    if (quote.expiresAt <= this.clock.now()) throw new ConflictError('Checkout quote expired; request a new quote');
    return quote;
  }

  /** Trùng Mã đơn → sinh mã khác, tối đa `MAX_ORDER_NUMBER_ATTEMPTS` lần; hết lượt là lỗi 500 (BR-ORD-03). */
  private async createOrder(order: Omit<NewOrder, 'orderNumber'>): Promise<PlacedOrder> {
    for (let attempt = 0; attempt < MAX_ORDER_NUMBER_ATTEMPTS; attempt++) {
      const result = await this.orders.create({ ...order, orderNumber: this.orderNumbers.next() });
      if (result.kind === 'created') return result.order;
    }
    throw new Error(`No unique order number after ${MAX_ORDER_NUMBER_ATTEMPTS} attempts`);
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
