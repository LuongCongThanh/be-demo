import type { Prisma } from '#src/generated/prisma/client.js';
import type {
  GoodsAtCancel as PrismaGoodsAtCancel,
  OrderStatus as PrismaOrderStatus,
  PaymentMethod as PrismaPaymentMethod,
} from '#src/generated/prisma/enums.js';
import type { GoodsAtCancel, OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';

/** Bản sao JSON thuần (Date thành chuỗi ISO) để ghi cột JSON. */
export function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma và const trong domain (dùng cho DTO/Swagger) lệch nhau. */
export const enumsMatchPrisma: [
  SameValues<PrismaOrderStatus, OrderStatus>,
  SameValues<PrismaPaymentMethod, PaymentMethod>,
  SameValues<PrismaGoodsAtCancel, GoodsAtCancel>,
] = [true, true, true];
