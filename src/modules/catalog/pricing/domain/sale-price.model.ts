import { salePriceStatus, type SalePriceStatus } from '#src/modules/catalog/pricing/domain/sale-price-status.js';

/** Giá khuyến mãi của một Biến thể; tiền là `bigint` (VND số nguyên) như trong DB. */
export interface SalePrice {
  id: string;
  variantId: string;
  price: bigint;
  startsAt: Date;
  endsAt: Date;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Giá khuyến mãi đang hiệu lực của một Biến thể (tối đa một mỗi Biến thể, BR-PRC-02). */
export interface ActiveSalePrice {
  price: number;
  startsAt: Date;
  endsAt: Date;
}

/** Biến thể nhận Giá khuyến mãi: Giá bán và trạng thái để kiểm BR-PRC-01. */
export interface SaleVariant {
  id: string;
  sku: string;
  price: bigint;
  status: 'ACTIVE' | 'ARCHIVED';
}

export interface SalePriceView {
  id: string;
  variantId: string;
  price: number;
  startsAt: Date;
  endsAt: Date;
  status: SalePriceStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const OVERLAP_MESSAGE = 'Overlaps another sale price of the same variant (BR-PRC-02)';

export function toSalePriceView(row: SalePrice, at: Date): SalePriceView {
  return {
    id: row.id,
    variantId: row.variantId,
    price: Number(row.price),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: salePriceStatus(row, at),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
