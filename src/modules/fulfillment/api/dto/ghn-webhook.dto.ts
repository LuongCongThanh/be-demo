import { BadRequestException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Tài liệu body callback trạng thái đơn của GHN (chỉ các trường hệ thống đọc). Không dùng làm kiểu tham số: GHN gửi
 * thêm nhiều trường (`Fee`, `ShipperName`…) mà `ValidationPipe` (`forbidNonWhitelisted`) sẽ từ chối, và GHN bỏ hẳn
 * callback bị trả 4xx. Controller kiểm ba trường bắt buộc bằng `parseGhnWebhook`.
 */
export class GhnWebhookDto {
  @ApiProperty({ description: 'GHN order code of the shipment', example: '5ENLKKHD' })
  OrderCode!: string;

  @ApiProperty({ description: 'GHN order status code', example: 'delivered' })
  Status!: string;

  @ApiProperty({ description: 'When GHN updated the order (ISO 8601)', example: '2026-12-24T03:15:00.000Z' })
  Time!: string;

  @ApiPropertyOptional({ description: 'Shop order code sent at creation (the order number)', example: 'ORD-20261224-0001' })
  ClientOrderCode?: string;

  @ApiPropertyOptional({ description: 'Callback event type', example: 'switch_status' })
  Type?: string;
}

export class GhnWebhookAckDto {
  @ApiProperty({ description: 'The callback was accepted (stored, a duplicate, or for an unknown order code)' })
  received!: true;
}

export interface GhnWebhook {
  orderCode: string;
  status: string;
  occurredAt: Date;
  body: Readonly<Record<string, unknown>>;
}

/** `OrderCode`, `Status` là chuỗi khác rỗng và `Time` là thời điểm hợp lệ; thiếu thì 400 (không thử lại được). */
export function parseGhnWebhook(body: unknown): GhnWebhook {
  const record = typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const { OrderCode: orderCode, Status: status, Time: time } = record;
  const occurredAt = typeof time === 'string' ? new Date(time) : null;
  if (!isFilled(orderCode) || !isFilled(status) || !occurredAt || Number.isNaN(occurredAt.getTime())) {
    throw new BadRequestException('GHN callback needs OrderCode, Status and a valid Time');
  }
  return { orderCode, status, occurredAt, body: record };
}

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}
