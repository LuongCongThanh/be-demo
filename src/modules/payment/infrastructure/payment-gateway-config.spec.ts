import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { PaymentGatewayConfig } from '#src/modules/payment/infrastructure/payment-gateway-config.js';

const configWith = (env: Record<string, string>) =>
  new PaymentGatewayConfig({ get: (key: string) => env[key] } as unknown as ConfigService);

describe('PaymentGatewayConfig', () => {
  it('keeps a reverse-proxy base path in the IPN and return URLs', () => {
    const config = configWith({ PUBLIC_API_URL: 'https://host.test/shop-api/', FRONTEND_URL: 'https://shop.test/vn' });

    expect(config.ipnUrl('VNPAY')).toBe('https://host.test/shop-api/api/v1/webhooks/vnpay/ipn');
    expect(config.returnUrl('payment-1')).toBe('https://shop.test/vn/payment/return?paymentId=payment-1');
  });

  it('fails with a generic message that does not name the missing setting', () => {
    const config = configWith({ PUBLIC_API_URL: 'http://insecure.test' });

    expect(() => config.required('MOMO_SECRET_KEY')).toThrow(
      new UnavailableError('Payment gateway is temporarily unavailable'),
    );
    expect(() => config.ipnUrl('MOMO')).toThrow(UnavailableError);
    expect(() => config.returnUrl('payment-1')).toThrow(UnavailableError);
  });
});
