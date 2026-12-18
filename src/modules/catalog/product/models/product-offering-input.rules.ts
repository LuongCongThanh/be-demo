import type { Product } from '#src/modules/catalog/product/models/product.model.js';

/** Ba cột lưu Phương thức bán của Sản phẩm (ADR 0019). */
export type OfferingColumns = Pick<Product, 'readyToWearEnabled' | 'bespokeEnabled' | 'bespokePriceFrom'>;

/** Hai khối Phương thức bán trong body tạo/sửa Sản phẩm; DTO của Admin triển khai hình dạng này. */
export interface OfferingsInput {
  readyToWear?: { enabled?: boolean };
  bespoke?: { enabled?: boolean; priceFrom?: number | null };
}

/** Input Admin → cột; giá trị vắng giữ nguyên cột, `priceFrom: null` xoá Giá từ. */
export function toOfferingColumns({ readyToWear, bespoke }: OfferingsInput): Partial<OfferingColumns> {
  return {
    ...(readyToWear?.enabled !== undefined && { readyToWearEnabled: readyToWear.enabled }),
    ...(bespoke?.enabled !== undefined && { bespokeEnabled: bespoke.enabled }),
    ...(bespoke?.priceFrom !== undefined && { bespokePriceFrom: bespoke.priceFrom === null ? null : BigInt(bespoke.priceFrom) }),
  };
}
