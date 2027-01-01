import type { FlagResolution, NewOrderFlag, OrderFlagState, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

/** Ghi `order_flags`. Hàm ghi nhập vào giao dịch đang mở nếu có. */
export abstract class OrderFlagRepository {
  abstract add(flag: NewOrderFlag): Promise<void>;
  /** Đơn đang có Cờ `type` chưa gỡ. */
  abstract hasOpen(orderId: string, type: OrderFlagType): Promise<boolean>;
  /** Cờ `flagId` của đúng đơn `orderId`, đã gỡ hay chưa; `null` khi đơn không có Cờ đó. */
  abstract findOfOrder(orderId: string, flagId: string): Promise<OrderFlagState | null>;
  /** Gỡ một Cờ còn mở; `false` khi Cờ đã được gỡ. */
  abstract resolve(flagId: string, resolution: FlagResolution): Promise<boolean>;
  /** Gỡ mọi Cờ `type` còn mở của đơn. */
  abstract resolveOpen(orderId: string, type: OrderFlagType, resolution: FlagResolution): Promise<void>;
  /** Số đơn có Cờ `SHIPMENT_CREATION_FAILED` chưa gỡ với `details.reason`, theo mã phường giao hàng; mỗi đơn đếm một lần. */
  abstract countOpenByWard(reason: string): Promise<Map<string, number>>;
}
