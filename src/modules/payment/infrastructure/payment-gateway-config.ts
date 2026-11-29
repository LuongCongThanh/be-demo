import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import type { PaymentGatewayName } from '#src/modules/payment/domain/payment.model.js';

/** Đường IPN mỗi Cổng gọi về (khai báo trong cổng merchant): `{PUBLIC_API_URL}/api/v1/webhooks/<gateway>/ipn`. */
export const IPN_PATH: Record<PaymentGatewayName, string> = {
  VNPAY: '/api/v1/webhooks/vnpay/ipn',
  MOMO: '/api/v1/webhooks/momo/ipn',
};

/** Cấu hình merchant đọc lúc dùng: thiếu thì chỉ Cổng đó báo `UnavailableError`, app vẫn khởi động. */
@Injectable()
export class PaymentGatewayConfig {
  private readonly logger = new Logger(PaymentGatewayConfig.name);

  constructor(private readonly config: ConfigService) {}

  required(name: string): string {
    const value = this.config.get<string>(name)?.trim();
    if (!value) throw this.misconfigured(`${name} is missing`);
    return value;
  }

  /** URL tuyệt đối từ biến `name` (hoặc `fallback`); mặc định chỉ nhận HTTPS. */
  absoluteUrl(name: string, fallback?: string, protocols = ['https:']): URL {
    const value = this.config.get<string>(name)?.trim() || fallback;
    if (!value) throw this.misconfigured(`${name} is missing`);
    try {
      const url = new URL(value);
      if (protocols.includes(url.protocol)) return url;
    } catch {
      // rơi xuống lỗi chung bên dưới
    }
    throw this.misconfigured(`${name} must be an absolute ${protocols.join('/')} URL`);
  }

  ipnUrl(gateway: PaymentGatewayName): string {
    return appendPath(this.absoluteUrl('PUBLIC_API_URL'), IPN_PATH[gateway]).toString();
  }

  /** Trang kết quả của Storefront; chỉ hiển thị "đang chờ xác nhận", không xác nhận thanh toán (BR-PAY-02). */
  returnUrl(paymentId: string): string {
    const url = appendPath(this.absoluteUrl('FRONTEND_URL', undefined, ['https:', 'http:']), '/payment/return');
    url.searchParams.set('paymentId', paymentId);
    return url.toString();
  }

  /** Tên biến chỉ ghi log phía server; client nhận message chung, không lộ cấu hình. */
  private misconfigured(reason: string): UnavailableError {
    this.logger.error(`Payment gateway configuration: ${reason}`);
    return new UnavailableError('Payment gateway is temporarily unavailable');
  }
}

/** Nối `path` vào sau đường dẫn gốc (giữ tiền tố của reverse proxy, ví dụ `https://host/shop-api`). */
function appendPath(base: URL, path: string): URL {
  const url = new URL(base.toString());
  url.pathname = `${url.pathname.replace(/\/+$/, '')}${path}`;
  return url;
}
