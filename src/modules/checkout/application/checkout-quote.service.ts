import { Injectable } from '@nestjs/common';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { CheckoutCalculatorService } from '#src/modules/checkout/application/checkout-calculator.service.js';
import { CheckoutQuoteRepository } from '#src/modules/checkout/application/ports/checkout-quote.repository.js';
import { normalizeInput, type CheckoutRequest } from '#src/modules/checkout/domain/checkout-input.js';
import { CHECKOUT_QUOTE_TTL_MS } from '#src/modules/checkout/domain/checkout-pricing.js';
import type { CheckoutQuoteResult } from '#src/modules/checkout/domain/checkout.model.js';

/** Tính thử: chụp giá, tồn kho và Voucher trong 15 phút, không giữ hàng (ADR-0013). */
@Injectable()
export class CheckoutQuoteService {
  constructor(
    private readonly calculator: CheckoutCalculatorService,
    private readonly quotes: CheckoutQuoteRepository,
  ) {}

  async quote(dto: CheckoutRequest, userId?: string): Promise<CheckoutQuoteResult> {
    const input = normalizeInput(dto);
    const now = new Date();
    const calculation = await this.calculator.calculate(input, userId, now, 'quote');
    if (calculation.total <= 0) throw new InvalidInputError('Order total must be greater than zero');

    const expiresAt = new Date(now.getTime() + CHECKOUT_QUOTE_TTL_MS);
    const quote = await this.quotes.create({
      userId: userId ?? null,
      input,
      lines: calculation.lines,
      subtotal: BigInt(calculation.subtotal),
      discount: BigInt(calculation.discount),
      shippingFee: BigInt(calculation.shippingFee),
      total: BigInt(calculation.total),
      fingerprint: calculation.fingerprint,
      expiresAt,
    });

    return {
      quoteId: quote.id,
      calculation,
      expiresAt,
      ...(input.voucherCode ? { voucherCode: input.voucherCode } : {}),
    };
  }
}
