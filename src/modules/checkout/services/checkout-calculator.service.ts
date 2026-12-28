import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import { FulfillmentService, type ShippingFee } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import { safeAmount } from '#src/modules/checkout/models/checkout-input.js';
import { calculateVoucherDiscount, fingerprint, isShippingFree, totalWeight } from '#src/modules/checkout/models/checkout-pricing.js';
import { CheckoutSettings } from '#src/modules/checkout/services/contracts/checkout-settings.port.js';
import type { CheckoutCalculation, CheckoutInput, CheckoutLine, CheckoutVoucher } from '#src/modules/checkout/models/checkout.model.js';

/**
 * Bước gọi tính toán. Cùng một tình huống, Tính thử trả 400/404 còn đặt đơn trả 409 (ADR-0013); đặt đơn
 * còn khoá dòng theo thứ tự Biến thể → tồn kho → Voucher (sau khoá Tính thử), mỗi loại theo id tăng dần.
 * Đặt đơn đưa vào Phí ship đã hỏi trước (`quoteShipping`), vì trong giao dịch không gọi GHN.
 */
export type CheckoutStep = 'quote' | { placementShipping: ShippingFee };

/** Phần của một đơn quyết định Phí ship: Tính thử đang tính hoặc đã lưu. */
type ShippingBasis = Pick<CheckoutCalculation, 'lines' | 'subtotal' | 'discount'>;

/** Tính dòng, giảm giá, phí ship, tổng và dấu vân tay từ Catalog, Inventory và Voucher. */
@Injectable()
export class CheckoutCalculatorService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly inventory: InventoryService,
    private readonly vouchers: VoucherService,
    private readonly settings: CheckoutSettings,
    private readonly fulfillment: FulfillmentService,
  ) {}

  /**
   * Phí ship: 0đ khi đạt Ngưỡng miễn phí ship, còn lại là phí GHN hoặc Phí ship dự phòng (BR-SHP-01..03).
   * Có thể chờ GHN nên gọi ngoài giao dịch.
   */
  async quoteShipping(input: CheckoutInput, { lines, subtotal, discount }: ShippingBasis): Promise<ShippingFee> {
    const { shippingFallbackFee, freeShippingThreshold } = await this.settings.getOperationalSettings();
    if (isShippingFree(subtotal, discount, freeShippingThreshold)) return { fee: 0, isFallback: false };
    return this.fulfillment.quoteShippingFee({
      wardCode: input.shippingWardCode,
      address: input.shippingAddress,
      weightGrams: totalWeight(lines),
      fallbackFee: shippingFallbackFee,
    });
  }

  async calculate(input: CheckoutInput, userId: string, now: Date, step: CheckoutStep): Promise<CheckoutCalculation> {
    const placement = step !== 'quote';
    const ids = input.items.map(({ variantId }) => variantId);
    const variants = await this.catalog.getPurchasableVariants(ids, { lockForUpdate: placement, at: now });
    if (variants.length !== ids.length) {
      const Unavailable = placement ? ConflictError : NotFoundError;
      throw new Unavailable('One or more variants are unavailable; request a new quote');
    }
    const stock = await this.inventory.getAvailability(ids, { lockForUpdate: placement });
    const variantsById = new Map(variants.map((variant) => [variant.id, variant]));
    const stockById = new Map(stock.map((level) => [level.variantId, level]));

    const lines: CheckoutLine[] = input.items.map(({ variantId, quantity }) => {
      const variant = variantsById.get(variantId);
      if (!variant) throw new NotFoundError(`Variant ${variantId} not found`);
      const availableQuantity = stockById.get(variantId)?.availableQuantity ?? 0;
      if (availableQuantity < quantity) {
        const Short = placement ? ConflictError : InvalidInputError;
        throw new Short(`Variant ${variantId} has ${availableQuantity} available; ${quantity} requested`);
      }
      const listPrice = safeAmount(variant.price);
      const unitPrice = variant.salePrice === null ? listPrice : safeAmount(variant.salePrice);
      return {
        variantId,
        productName: variant.productName,
        sku: variant.sku,
        sizeName: variant.sizeName,
        colorName: variant.colorName,
        quantity,
        listPrice,
        unitPrice,
        lineTotal: safeAmount(BigInt(unitPrice) * BigInt(quantity)),
        availableQuantity,
        weightGrams: variant.weightGrams,
      };
    });

    const subtotal = safeAmount(lines.reduce((sum, line) => sum + BigInt(line.lineTotal), 0n));
    const voucher = await this.findVoucher(input, userId, subtotal, now, placement);
    const discount = calculateVoucherDiscount(subtotal, voucher);
    const totalWeightGrams = totalWeight(lines);
    if (totalWeightGrams > 2_147_483_647) {
      throw new InvalidInputError('Total shipment weight exceeds the supported range');
    }
    const shipping = step === 'quote' ? await this.quoteShipping(input, { lines, subtotal, discount }) : step.placementShipping;
    // Cấu hình vận hành đọc mỗi lần (Ticket 89 AC11): giá trị thuộc kết quả nên đổi cấu hình làm lệch fingerprint (409).
    const { codMaxOrderTotal: codLimit } = await this.settings.getOperationalSettings();
    const total = safeAmount(BigInt(subtotal) - BigInt(discount) + BigInt(shipping.fee));
    const result = {
      lines,
      voucher,
      subtotal,
      discount,
      shippingFee: shipping.fee,
      shippingFeeFallback: shipping.isFallback,
      total,
      codLimit,
    };
    return {
      ...result,
      totalWeightGrams,
      // Số tồn không thuộc fingerprint (ordering.md mục 5.1): tồn đổi mà vẫn đủ hàng thì quote còn hiệu lực;
      // thiếu hàng do bước đặt đơn kiểm dưới khoá dòng.
      fingerprint: fingerprint({ input, ...result, lines: lines.map(withoutStock), totalWeightGrams }),
    };
  }

  /** `VoucherService` báo `InvalidInputError` (400); lúc đặt đơn cùng message đổi sang 409. */
  private async findVoucher(input: CheckoutInput, userId: string, subtotal: number, now: Date, placement: boolean): Promise<CheckoutVoucher | null> {
    if (!input.voucherCode) return null;
    try {
      return await this.vouchers.evaluate(input.voucherCode, { phone: input.contactPhone, userId }, subtotal, {
        lockForUpdate: placement,
        now,
      });
    } catch (error) {
      // Chỉ hai lỗi điều kiện Voucher; lỗi số tiền vượt phạm vi giữ 400 như trước.
      if (placement && error instanceof InvalidInputError && error.message.startsWith('Voucher "')) {
        throw new ConflictError(error.message);
      }
      throw error;
    }
  }
}

function withoutStock({ availableQuantity: _available, ...line }: CheckoutLine) {
  return line;
}
