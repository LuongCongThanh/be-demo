import type { Prisma } from '#src/generated/prisma/client.js';
import type {
  OrderStatus as PrismaOrderStatus,
  PaymentMethod as PrismaPaymentMethod,
} from '#src/generated/prisma/enums.js';
import type { OrderStatus, PaymentMethod } from '#src/modules/checkout/domain/checkout.model.js';

/** Bản sao JSON thuần (Date thành chuỗi ISO) để ghi cột JSON. */
export function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma và const trong domain (dùng cho DTO/Swagger) lệch nhau. */
export const enumsMatchPrisma: [
  SameValues<PrismaOrderStatus, OrderStatus>,
  SameValues<PrismaPaymentMethod, PaymentMethod>,
] = [true, true];
