import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import { GoodsAtCancel, OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';

// Các DTO response lồng nhau ở cùng một file: import chéo giữa hai file DTO làm class còn `undefined` lúc nạp.

const STAFF_ORDER_ACTIONS = ['CONFIRM', 'START_PACKING', 'CANCEL'] as const;
const ORDER_ACTOR_TYPES = ['BUYER', 'STAFF', 'SYSTEM'] as const;

export class AdminOrderSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'FS2612-7K3QZD' })
  orderNumber: string;

  @ApiProperty()
  placedAt: Date;

  @ApiProperty({ description: 'Buyer name as entered at placement' })
  contactName: string;

  @ApiProperty({ description: 'Buyer contact phone' })
  contactPhone: string;

  @ApiProperty({ description: 'Order total in VND' })
  total: number;

  @ApiProperty({ enum: OrderStatus, enumName: 'OrderStatus' })
  status: OrderStatus;

  @ApiProperty({ enum: PaymentMethod, enumName: 'PaymentMethod' })
  paymentMethod: PaymentMethod;
}

export class PaginatedAdminOrdersResponseDto {
  @ApiProperty({ type: [AdminOrderSummaryDto] })
  data: AdminOrderSummaryDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}

/** Bản chụp lúc đặt (BR-ORD-02) kèm phần Voucher phân bổ cho dòng (ADR 0012). */
export class AdminOrderLineDto {
  @ApiProperty({ format: 'uuid', description: 'orderItemId when recording a return' })
  id: string;

  @ApiProperty()
  productName: string;

  @ApiProperty()
  sku: string;

  @ApiProperty()
  sizeName: string;

  @ApiProperty()
  colorName: string;

  @ApiProperty({ description: 'List price in VND at placement' })
  listPrice: number;

  @ApiProperty({ description: 'Applied unit price in VND at placement' })
  unitPrice: number;

  @ApiProperty()
  quantity: number;

  @ApiProperty()
  lineTotal: number;

  @ApiProperty({ description: 'Share of the voucher discount allocated to this line' })
  voucherDiscount: number;
}

export class AdminOrderStatusChangeDto {
  @ApiProperty({ enum: OrderStatus, enumName: 'OrderStatus', nullable: true })
  fromStatus: OrderStatus | null;

  @ApiProperty({ enum: OrderStatus, enumName: 'OrderStatus' })
  toStatus: OrderStatus;

  @ApiProperty({ example: 'T6', description: 'Transition code of business/05 §3' })
  transition: string;

  @ApiProperty({ enum: ORDER_ACTOR_TYPES, enumName: 'OrderActorType' })
  actorType: (typeof ORDER_ACTOR_TYPES)[number];

  @ApiProperty({ type: String, nullable: true, description: 'Full name of the account that made the change' })
  actorName: string | null;

  @ApiProperty({ type: String, nullable: true })
  reason: string | null;

  @ApiProperty()
  createdAt: Date;
}

export class AdminOrderFlagDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: OrderFlagType, enumName: 'OrderFlagType' })
  type: OrderFlagType;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    example: { ghnStatus: 'lost' },
    description: 'Why the order was flagged; holds no personal data',
  })
  details: Record<string, unknown> | null;

  @ApiProperty()
  createdAt: Date;
}

export class AdminOrderDetailDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'FS2612-7K3QZD' })
  orderNumber: string;

  @ApiProperty({ enum: OrderStatus, enumName: 'OrderStatus' })
  status: OrderStatus;

  @ApiProperty({ enum: PaymentMethod, enumName: 'PaymentMethod' })
  paymentMethod: PaymentMethod;

  @ApiProperty()
  placedAt: Date;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'Customer account of the order; null for a legacy order' })
  customerId: string | null;

  @ApiProperty()
  contactName: string;

  @ApiProperty()
  contactPhone: string;

  @ApiProperty({ type: String, nullable: true })
  contactEmail: string | null;

  @ApiProperty()
  shippingProvinceCode: string;

  @ApiProperty()
  shippingWardCode: string;

  @ApiProperty()
  shippingAddress: string;

  @ApiProperty()
  subtotal: number;

  @ApiProperty()
  discount: number;

  @ApiProperty()
  shippingFee: number;

  @ApiProperty()
  total: number;

  @ApiProperty({ type: String, nullable: true, example: 'SALE10' })
  voucherCode: string | null;

  @ApiProperty({ type: [AdminOrderLineDto] })
  items: AdminOrderLineDto[];

  @ApiProperty({ type: [AdminOrderStatusChangeDto], description: 'Status changes, oldest first' })
  statusHistory: AdminOrderStatusChangeDto[];

  @ApiProperty({ type: [AdminOrderFlagDto], description: 'Unresolved flags, oldest first' })
  openFlags: AdminOrderFlagDto[];

  @ApiProperty({
    enum: GoodsAtCancel,
    enumName: 'GoodsAtCancel',
    nullable: true,
    description: 'Where the goods were when Staff cancelled a shipping order (T14); null for every other order',
  })
  goodsAtCancel: GoodsAtCancel | null;

  @ApiProperty({ description: 'Goods wait for Staff to confirm they are back in the warehouse' })
  awaitingRestock: boolean;

  @ApiProperty({ type: Date, nullable: true, description: 'When the goods of a returned or cancelled shipment went back to stock' })
  restockedAt: Date | null;

  @ApiProperty({
    enum: STAFF_ORDER_ACTIONS,
    enumName: 'StaffOrderAction',
    isArray: true,
    description: 'Actions the caller may take now, computed from the status, payment method, open flags and permissions',
  })
  allowedActions: (typeof STAFF_ORDER_ACTIONS)[number][];

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Other orders returned to sender with the same contact phone (BR-ORD-11); null for online orders',
  })
  previousReturnedToSenderCount: number | null;
}
