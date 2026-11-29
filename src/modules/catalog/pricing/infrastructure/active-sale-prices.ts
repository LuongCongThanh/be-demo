import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { ActiveSalePrice } from '#src/modules/catalog/pricing/domain/sale-price.model.js';

export type { ActiveSalePrice } from '#src/modules/catalog/pricing/domain/sale-price.model.js';

/**
 * Giá khuyến mãi đang hiệu lực tại `at` của các Biến thể (tối đa một mỗi Biến thể, BR-PRC-02).
 * `PrismaSalePriceRepository.findActive` dùng hàm này; `cart` (chưa chuyển kiến trúc) còn gọi thẳng
 * cho đến task 45, khi cart đọc giá qua `CatalogService.getPurchasableVariants()`.
 */
export async function findActiveSalePrices(
  db: Pick<PrismaService, 'salePrice'>,
  variantIds: string[],
  at: Date,
): Promise<Map<string, ActiveSalePrice>> {
  if (variantIds.length === 0) return new Map();
  const rows = await db.salePrice.findMany({
    where: { variantId: { in: variantIds }, startsAt: { lte: at }, endsAt: { gt: at } },
    select: { variantId: true, price: true, startsAt: true, endsAt: true },
  });
  return new Map(rows.map(({ variantId, price, ...rest }) => [variantId, { ...rest, price: Number(price) }]));
}
