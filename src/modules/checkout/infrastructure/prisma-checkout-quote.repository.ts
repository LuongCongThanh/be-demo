import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { CheckoutQuoteRepository } from '#src/modules/checkout/application/ports/checkout-quote.repository.js';
import type { CheckoutInput, CheckoutQuote, NewCheckoutQuote } from '#src/modules/checkout/domain/checkout.model.js';
import { asJson } from '#src/modules/checkout/infrastructure/checkout-prisma.js';

@Injectable()
export class PrismaCheckoutQuoteRepository extends CheckoutQuoteRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async create(quote: NewCheckoutQuote): Promise<{ id: string }> {
    const created = await this.txHost.tx.checkoutQuote.create({
      data: { ...quote, input: asJson(quote.input), lines: asJson(quote.lines) },
      select: { id: true },
    });
    return { id: created.id };
  }

  async findById(id: string, options?: { lockForUpdate?: boolean }): Promise<CheckoutQuote | null> {
    const { tx } = this.txHost;
    if (options?.lockForUpdate) {
      if (!this.txHost.isTransactionActive()) {
        throw new Error('lockForUpdate requires an active transaction: call it inside TransactionRunner.run()');
      }
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM checkout_quotes WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (locked.length === 0) return null;
    }
    const quote = await tx.checkoutQuote.findUnique({ where: { id } });
    if (!quote) return null;
    return {
      id: quote.id,
      userId: quote.userId,
      input: quote.input as unknown as CheckoutInput,
      fingerprint: quote.fingerprint,
      expiresAt: quote.expiresAt,
    };
  }
}
