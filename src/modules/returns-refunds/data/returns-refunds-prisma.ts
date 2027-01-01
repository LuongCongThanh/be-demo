import type {
  RefundReason as PrismaRefundReason,
  RefundStatus as PrismaRefundStatus,
  ReturnChannel as PrismaReturnChannel,
  ReturnReason as PrismaReturnReason,
  ReturnStatus as PrismaReturnStatus,
} from '#src/generated/prisma/enums.js';
import type { RefundReason, RefundStatus } from '#src/modules/returns-refunds/models/refund.model.js';
import type { ReturnChannel, ReturnReason, ReturnStatus } from '#src/modules/returns-refunds/models/return.model.js';

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma và const trong `models/` lệch nhau. */
export const enumsMatchPrisma: [
  SameValues<PrismaReturnStatus, ReturnStatus>,
  SameValues<PrismaReturnChannel, ReturnChannel>,
  SameValues<PrismaReturnReason, ReturnReason>,
  SameValues<PrismaRefundReason, RefundReason>,
  SameValues<PrismaRefundStatus, RefundStatus>,
] = [true, true, true, true, true];
