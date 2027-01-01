import { ApiProperty } from '@nestjs/swagger';
import { RefundStatus } from '#src/modules/returns-refunds/models/refund.model.js';
import { ReturnChannel, ReturnReason, ReturnStatus } from '#src/modules/returns-refunds/models/return.model.js';

const SHIPPING_PAYERS = ['SHOP', 'CUSTOMER'] as const;

// Các DTO response lồng nhau ở cùng một file: import chéo giữa hai file DTO làm class còn `undefined` lúc nạp.

export class ReturnItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  orderItemId: string;

  @ApiProperty()
  quantityReturned: number;

  @ApiProperty({ type: Number, nullable: true, description: 'Null until the return is decided' })
  quantityAccepted: number | null;

  @ApiProperty({ type: Boolean, nullable: true, description: 'Whether the accepted quantity went back to stock; null until decided' })
  restock: boolean | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Refund of this line in VND; null until decided' })
  refundAmount: number | null;
}

export class ReturnRefundDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'VND' })
  amount: number;

  @ApiProperty({ enum: RefundStatus, enumName: 'RefundStatus' })
  status: RefundStatus;
}

export class ReturnDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  orderId: string;

  @ApiProperty({ enum: ReturnStatus, enumName: 'ReturnStatus' })
  status: ReturnStatus;

  @ApiProperty({ description: 'When the server received the request of Staff' })
  requestedAt: Date;

  @ApiProperty({ enum: ReturnChannel, enumName: 'ReturnChannel' })
  channel: ReturnChannel;

  @ApiProperty({ enum: ReturnReason, enumName: 'ReturnReason' })
  reason: ReturnReason;

  @ApiProperty({
    enum: SHIPPING_PAYERS,
    enumName: 'ReturnShippingPayer',
    description: 'Derived from the reason; the fee is settled outside the system and never part of the refund',
  })
  returnShippingPaidBy: (typeof SHIPPING_PAYERS)[number];

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({ type: Date, nullable: true })
  receivedAt: Date | null;

  @ApiProperty({ type: Date, nullable: true })
  decidedAt: Date | null;

  @ApiProperty({ type: [ReturnItemDto] })
  items: ReturnItemDto[];

  @ApiProperty({ type: ReturnRefundDto, nullable: true, description: 'Null before the decision, for a rejected return and for a refund of 0' })
  refund: ReturnRefundDto | null;
}
