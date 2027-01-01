/** Cùng giá trị với enum Prisma (`returns-refunds-prisma.ts` kiểm lúc biên dịch). Vòng đời: business/05 §4.4. */
export const ReturnStatus = { RECORDED: 'RECORDED', RECEIVED: 'RECEIVED', ACCEPTED: 'ACCEPTED', REJECTED: 'REJECTED' } as const;
export type ReturnStatus = (typeof ReturnStatus)[keyof typeof ReturnStatus];

/** Kênh Người mua gửi yêu cầu (BR-RET-04). */
export const ReturnChannel = { HOTLINE: 'HOTLINE', ZALO: 'ZALO' } as const;
export type ReturnChannel = (typeof ReturnChannel)[keyof typeof ReturnChannel];

/** Lý do Đổi trả (BR-RET-10): quyết định có áp chặn giảm trên 50% không và ai chịu phí ship gửi trả. */
export const ReturnReason = { DEFECTIVE: 'DEFECTIVE', WRONG_ITEM: 'WRONG_ITEM', CHANGED_MIND: 'CHANGED_MIND' } as const;
export type ReturnReason = (typeof ReturnReason)[keyof typeof ReturnReason];

/** Một dòng Đổi trả; ba trường cuối là `null` tới khi Staff quyết định (BR-RET-08). */
export interface ReturnLine {
  id: string;
  orderItemId: string;
  quantityReturned: number;
  quantityAccepted: number | null;
  restock: boolean | null;
  refundAmount: bigint | null;
}

export interface ReturnRecord {
  id: string;
  orderId: string;
  status: ReturnStatus;
  requestedAt: Date;
  channel: ReturnChannel;
  reason: ReturnReason;
  notes: string | null;
  receivedAt: Date | null;
  decidedAt: Date | null;
  items: ReturnLine[];
}

export interface NewReturn {
  orderId: string;
  requestedAt: Date;
  channel: ReturnChannel;
  reason: ReturnReason;
  createdById: string;
  items: { orderItemId: string; quantityReturned: number }[];
}

/** Quyết định của Staff cho một dòng. */
export interface LineDecision {
  returnItemId: string;
  quantityAccepted: number;
  restock: boolean;
}

/** Dòng đã tính xong để lưu: số hoàn của dòng trong lần Đổi trả này (BR-RET-07). */
export interface DecidedLine {
  id: string;
  variantId: string;
  quantityAccepted: number;
  restock: boolean;
  refundAmount: bigint;
}

export interface ReturnDecision {
  status: typeof ReturnStatus.ACCEPTED | typeof ReturnStatus.REJECTED;
  decidedById: string;
  decidedAt: Date;
  lines: DecidedLine[];
}
