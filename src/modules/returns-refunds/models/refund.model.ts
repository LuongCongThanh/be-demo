/** Cùng giá trị với enum Prisma (`returns-refunds-prisma.ts` kiểm lúc biên dịch). Nguồn phát sinh: BR-REF-02. */
export const RefundReason = {
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  RETURNED_TO_SENDER: 'RETURNED_TO_SENDER',
  RETURN_ACCEPTED: 'RETURN_ACCEPTED',
  AMOUNT_MISMATCH: 'AMOUNT_MISMATCH',
  UNEXPECTED_PAYMENT: 'UNEXPECTED_PAYMENT',
} as const;
export type RefundReason = (typeof RefundReason)[keyof typeof RefundReason];

export const RefundStatus = { REQUESTED: 'REQUESTED', REFUNDED: 'REFUNDED' } as const;
export type RefundStatus = (typeof RefundStatus)[keyof typeof RefundStatus];

export const RefundSourceKind = { PAYMENT: 'PAYMENT', COD_COLLECTION: 'COD_COLLECTION' } as const;
export type RefundSourceKind = (typeof RefundSourceKind)[keyof typeof RefundSourceKind];

/** Nguồn tiền đã nhận mà một Hoàn tiền gắn vào (BR-REF-01): một Thanh toán online hoặc Khoản thu COD. */
export interface RefundSource {
  kind: RefundSourceKind;
  id: string;
  orderId: string;
  amountReceived: bigint;
}

export interface Refund {
  id: string;
  orderId: string;
  paymentId: string | null;
  codCollectionId: string | null;
  returnId: string | null;
  reason: RefundReason;
  amount: bigint;
  status: RefundStatus;
  gatewayRefundRef: string | null;
  bankTransferRef: string | null;
  receivingAccountLast4: string | null;
  refundedAt: Date | null;
  createdAt: Date;
}

export interface NewRefund {
  source: RefundSource;
  returnId: string | null;
  reason: RefundReason;
  amount: bigint;
}

/** Staff đã hoàn tiền ở trang của Cổng hoặc chuyển khoản; chỉ 4 số cuối tài khoản, không số đầy đủ (ADR 0018). */
export interface RefundRecording {
  gatewayRefundRef?: string;
  bankTransferRef?: string;
  receivingAccountLast4?: string;
  refundedAt: Date;
}

export interface RefundQuery {
  page: number;
  limit: number;
  status?: RefundStatus;
  reason?: RefundReason;
}

/** Dòng danh sách Hoàn tiền: kèm Mã đơn và giao dịch gốc ở Cổng để Staff hoàn đúng khoản (BR-REF-01). */
export interface RefundView extends Refund {
  orderNumber: string;
  gateway: string | null;
  gatewayTxnRef: string | null;
}
