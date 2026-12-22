import type { Paginated } from '#src/common/pagination/paginate.js';
import type { BuyerOrderDetail, BuyerOrderSummary } from '#src/modules/checkout/models/buyer-order.model.js';
import type {
  BuyerOrderDetailDto,
  BuyerOrderSummaryDto,
  PaginatedBuyerOrdersResponseDto,
} from '#src/modules/checkout/storefront/dto/buyer-order.dto.js';

/** Allow-list: chỉ các trường dưới đây ra khỏi API, kể cả khi model có thêm trường. */
export function toBuyerOrderPage({ data, meta }: Paginated<BuyerOrderSummary>): PaginatedBuyerOrdersResponseDto {
  return { data: data.map(toBuyerOrderSummary), meta };
}

function toBuyerOrderSummary(order: BuyerOrderSummary): BuyerOrderSummaryDto {
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    paymentMethod: order.paymentMethod,
    total: order.total,
    itemCount: order.itemCount,
    placedAt: order.placedAt,
  };
}

export function toBuyerOrderDetail(order: BuyerOrderDetail): BuyerOrderDetailDto {
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    paymentMethod: order.paymentMethod,
    placedAt: order.placedAt,
    contactName: order.contactName,
    contactPhone: order.contactPhone,
    contactEmail: order.contactEmail,
    shippingProvinceCode: order.shippingProvinceCode,
    shippingWardCode: order.shippingWardCode,
    shippingAddress: order.shippingAddress,
    subtotal: order.subtotal,
    discount: order.discount,
    shippingFee: order.shippingFee,
    total: order.total,
    voucherCode: order.voucherCode,
    items: order.items.map((item) => ({
      productName: item.productName,
      sku: item.sku,
      sizeName: item.sizeName,
      colorName: item.colorName,
      listPrice: item.listPrice,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
      voucherDiscount: item.voucherDiscount,
    })),
  };
}
