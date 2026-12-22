import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';

// Các DTO response lồng nhau ở cùng một file: import chéo giữa hai file DTO làm class còn `undefined` lúc nạp.

export class ListBuyerOrdersQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: OrderStatus, enumName: 'OrderStatus', example: OrderStatus.PLACED })
  @IsOptional()
  @IsIn(Object.values(OrderStatus))
  status?: OrderStatus;
}

export class BuyerOrderSummaryDto {
  @ApiProperty({ example: 'FS2612-7K3QZD' })
  orderNumber: string;

  @ApiProperty({ enum: OrderStatus, enumName: 'OrderStatus' })
  status: OrderStatus;

  @ApiProperty({ enum: PaymentMethod, enumName: 'PaymentMethod' })
  paymentMethod: PaymentMethod;

  @ApiProperty({ description: 'Order total in VND' })
  total: number;

  @ApiProperty({ description: 'Number of order lines' })
  itemCount: number;

  @ApiProperty()
  placedAt: Date;
}

export class PaginatedBuyerOrdersResponseDto {
  @ApiProperty({ type: [BuyerOrderSummaryDto] })
  data: BuyerOrderSummaryDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}

/** Bản chụp lúc đặt (BR-ORD-02); sửa Sản phẩm sau đó không đổi các giá trị này. */
export class BuyerOrderLineDto {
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

export class BuyerOrderDetailDto {
  @ApiProperty({ example: 'FS2612-7K3QZD' })
  orderNumber: string;

  @ApiProperty({ enum: OrderStatus, enumName: 'OrderStatus' })
  status: OrderStatus;

  @ApiProperty({ enum: PaymentMethod, enumName: 'PaymentMethod' })
  paymentMethod: PaymentMethod;

  @ApiProperty()
  placedAt: Date;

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

  @ApiProperty({ type: [BuyerOrderLineDto] })
  items: BuyerOrderLineDto[];
}
