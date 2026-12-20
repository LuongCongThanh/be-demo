import type { Fabric } from '#src/modules/catalog/fabric/models/fabric.model.js';
import type { ActiveSalePrice } from '#src/modules/catalog/pricing/models/sale-price.model.js';
import type { StyleOption } from '#src/modules/catalog/style-option/models/style-option.model.js';
import type { BespokeOptionSet } from '#src/modules/catalog/product/models/bespoke-options.js';
import type { Product, ProductWithDetails, VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';
import type { ReadyToWearStats } from '#src/modules/catalog/product/models/ready-to-wear-stats.js';
import type { SuitComponentLink, SuitComponentType } from '#src/modules/catalog/product/models/suit.rules.js';

/** Chi tiết Back-office: bản ghi đầy đủ, Vải đã chọn, món Bộ vest; `stats` theo Giá bán, chỉ khi bật Hàng có sẵn. */
export type AdminProductDetail = ProductWithDetails & {
  fabricIds: string[];
  suitComponents: SuitComponentLink[];
  stats?: ReadyToWearStats;
};

/** Biến thể trên storefront kèm Giá áp dụng (BR-PRC-03); `price` vẫn là Giá bán. */
export type PricedVariant = VariantWithOptions & {
  effectivePrice: number;
  salePrice: Pick<ActiveSalePrice, 'price' | 'endsAt'> | null;
};

/** Một món đang bán của Bộ vest (US-104 AC5): Biến thể kèm còn hàng, `stats` theo Giá áp dụng. */
export interface SuitComponentDetail {
  garmentType: SuitComponentType;
  product: Product;
  stats: ReadyToWearStats;
  variants: (PricedVariant & { inStock: boolean })[];
}

/** Tuỳ chọn May đo đang hiện (BR-CAT-25.1): Vải của Sản phẩm và kiểu theo `styleKind`. */
export interface BespokeOptions extends BespokeOptionSet {
  fabrics: Fabric[];
  styles: StyleOption[] | null;
}

/** Chi tiết storefront: Biến thể bán được kèm Giá áp dụng; `stats` chỉ khi bật Hàng có sẵn. */
export type StorefrontProductDetail = Omit<ProductWithDetails, 'variants'> & {
  variants: PricedVariant[];
  stats?: ReadyToWearStats;
  bespokeOptions: BespokeOptions | null;
  suitComponents: SuitComponentDetail[];
};
