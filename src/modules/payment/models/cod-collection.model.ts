/** Cùng giá trị với enum Prisma `CodCollectionStatus` (`enumsMatchPrisma` ở `data/prisma/payment-prisma.ts` kiểm lúc biên dịch). */
export const CodCollectionStatus = {
  PENDING: 'PENDING',
  COLLECTED: 'COLLECTED',
  CANCELLED: 'CANCELLED',
} as const;
export type CodCollectionStatus = (typeof CodCollectionStatus)[keyof typeof CodCollectionStatus];

/** Khoản thu COD của một đơn: số tiền GHN thu hộ, bằng Tổng tiền đơn (BR-SHP-07). Tiền là số nguyên VND. */
export interface CodCollection {
  id: string;
  orderId: string;
  amount: bigint;
  status: CodCollectionStatus;
  collectedAt: Date | null;
}

/** Phần của Đơn hàng mà `payment` cần để tạo khoản thu; checkout truyền vào, `payment` không đọc bảng `orders`. */
export interface CodReceivableOrder {
  id: string;
  total: bigint;
}
