import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import type { StaffBulkResult } from '#src/modules/checkout/services/staff-order-transitions.service.js';
import type { BulkOrderActionResponseDto } from '#src/modules/checkout/admin/dto/staff-order-action.dto.js';
import type { AdminOrderDetail, AdminOrderSummary } from '#src/modules/checkout/models/admin-order.model.js';
import type {
  AdminOrderDetailDto,
  AdminOrderSummaryDto,
  PaginatedAdminOrdersResponseDto,
} from '#src/modules/checkout/admin/dto/admin-order-response.dto.js';

/** Lỗi của từng đơn trong request hàng loạt, cùng status và `code` như khi gọi đơn lẻ. */
export function toBulkOrderResponse(results: StaffBulkResult[]): BulkOrderActionResponseDto {
  return {
    results: results.map((result) =>
      result.ok
        ? { orderId: result.orderId, ok: true, status: result.status }
        : {
            orderId: result.orderId,
            ok: false,
            error: {
              statusCode: result.error instanceof NotFoundError ? 404 : 409,
              ...(result.error.code ? { code: result.error.code } : {}),
              message: result.error.message,
            },
          },
    ),
  };
}

/** Allow-list: chỉ các trường dưới đây ra khỏi API, kể cả khi model có thêm trường. */
export function toAdminOrderPage({ data, meta }: Paginated<AdminOrderSummary>): PaginatedAdminOrdersResponseDto {
  return { data: data.map(toAdminOrderSummary), meta };
}

function toAdminOrderSummary(order: AdminOrderSummary): AdminOrderSummaryDto {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    placedAt: order.placedAt,
    contactName: order.contactName,
    contactPhone: order.contactPhone,
    total: order.total,
    status: order.status,
    paymentMethod: order.paymentMethod,
  };
}

export function toAdminOrderDetail(order: AdminOrderDetail): AdminOrderDetailDto {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentMethod: order.paymentMethod,
    placedAt: order.placedAt,
    customerId: order.customerId,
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
      id: item.id,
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
    statusHistory: order.statusHistory.map((change) => ({
      fromStatus: change.fromStatus,
      toStatus: change.toStatus,
      transition: change.transition,
      actorType: change.actorType,
      actorName: change.actorName,
      reason: change.reason,
      createdAt: change.createdAt,
    })),
    openFlags: order.openFlags.map(({ id, type, details, createdAt }) => ({ id, type, details, createdAt })),
    goodsAtCancel: order.goodsAtCancel,
    awaitingRestock: order.awaitingRestock,
    restockedAt: order.restockedAt,
    allowedActions: order.allowedActions,
    previousReturnedToSenderCount: order.previousReturnedToSenderCount,
  };
}
