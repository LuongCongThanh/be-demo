import type { Prisma } from '#src/generated/prisma/client.js';
import type {
  CodCollectionStatus as PrismaCodCollectionStatus,
  PaymentGateway as PrismaPaymentGateway,
  PaymentStatus as PrismaPaymentStatus,
} from '#src/generated/prisma/enums.js';
import type { CodCollectionStatus } from '#src/modules/payment/models/cod-collection.model.js';
import type { Payment, PaymentGatewayName, PaymentStatus } from '#src/modules/payment/models/payment.model.js';

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma và const trong domain lệch nhau. */
export const enumsMatchPrisma: [
  SameValues<PrismaPaymentGateway, PaymentGatewayName>,
  SameValues<PrismaPaymentStatus, PaymentStatus>,
  SameValues<PrismaCodCollectionStatus, CodCollectionStatus>,
] = [true, true, true];

export const PAYMENT_SELECT = {
  id: true,
  orderId: true,
  gateway: true,
  gatewayTxnRef: true,
  amountRequested: true,
  status: true,
  paymentUrl: true,
  paymentUrlExpiresAt: true,
  createdAt: true,
} satisfies Prisma.PaymentSelect;

export function toPayment(row: Prisma.PaymentGetPayload<{ select: typeof PAYMENT_SELECT }>): Payment {
  return row;
}

/** Bản JSON thuần để lưu cột JSONB (bỏ `undefined`, Date thành chuỗi ISO). */
export function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}
