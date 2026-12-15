import { createHmac } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError, UnavailableError } from '#src/common/errors/business-errors.js';
import { MomoGateway } from '#src/modules/payment/data/gateways/momo/momo.gateway.js';
import { momoExpireMinutes, momoStatus } from '#src/modules/payment/data/gateways/momo/momo-protocol.js';
import { PaymentGatewayConfig } from '#src/modules/payment/data/gateways/payment-gateway-config.js';

const env: Record<string, string> = {
  MOMO_PARTNER_CODE: 'MOMOTEST01',
  MOMO_ACCESS_KEY: 'merchant-access-key',
  MOMO_SECRET_KEY: 'momo-test-secret',
  PUBLIC_API_URL: 'https://api.example.test',
  FRONTEND_URL: 'https://shop.example.test',
};
const gateway = new MomoGateway(new PaymentGatewayConfig({ get: (key: string) => env[key] } as unknown as ConfigService));
const sha256 = (data: string) => createHmac('sha256', 'momo-test-secret').update(data, 'utf8').digest('hex');

/** IPN như MoMo gửi: body không có `accessKey`; chữ ký dùng `accessKey` của merchant. */
function signedIpn(overrides: Record<string, string | number> = {}) {
  const body: Record<string, string | number> = {
    partnerCode: 'MOMOTEST01',
    orderId: 'FS2611-7K3QZD-ABC234',
    requestId: 'FS2611-7K3QZD-ABC234',
    amount: 230000,
    orderInfo: 'Thanh toan don hang FS2611-7K3QZD',
    orderType: 'momo_wallet',
    transId: 4088878653,
    resultCode: 0,
    message: 'Successful.',
    payType: 'qr',
    responseTime: 1764385380000,
    extraData: '',
    ...overrides,
  };
  const data = [
    'accessKey=merchant-access-key',
    `amount=${body.amount}`,
    `extraData=${body.extraData}`,
    `message=${body.message}`,
    `orderId=${body.orderId}`,
    `orderInfo=${body.orderInfo}`,
    `orderType=${body.orderType}`,
    `partnerCode=${body.partnerCode}`,
    `payType=${body.payType}`,
    `requestId=${body.requestId}`,
    `responseTime=${body.responseTime}`,
    `resultCode=${body.resultCode}`,
    `transId=${body.transId}`,
  ].join('&');
  return { ...body, signature: sha256(data) };
}

describe('momo protocol', () => {
  it.each([
    ['0', 'CAPTURED'],
    ['1000', 'PENDING'],
    ['7000', 'PENDING'],
    ['9000', 'PENDING'],
    ['1006', 'FAILED'],
  ] as const)('result code %s is %s', (code, expected) => {
    expect(momoStatus(code)).toBe(expected);
  });

  it('gives the link the minutes left until the shared expiry, at least one', () => {
    const now = new Date('2026-11-29T10:01:30.000Z');
    expect(momoExpireMinutes(new Date('2026-11-29T10:10:00.000Z'), now)).toBe(8);
    expect(momoExpireMinutes(new Date('2026-11-29T10:01:40.000Z'), now)).toBe(1);
  });
});

describe('MomoGateway', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('verifies an IPN that carries no accessKey using the merchant access key', () => {
    expect(gateway.verifyNotification(signedIpn())).toMatchObject({
      gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
      status: 'CAPTURED',
      amountCaptured: 230_000n,
      gatewayTxnId: '4088878653',
    });
  });

  it('rejects a tampered IPN and one for another merchant', () => {
    expect(() => gateway.verifyNotification({ ...signedIpn(), amount: 1000 })).toThrow(InvalidInputError);
    expect(() => gateway.verifyNotification(signedIpn({ partnerCode: 'OTHER' }))).toThrow(InvalidInputError);
  });

  it('gives repeated IPNs of the same result the same dedup key', () => {
    const first = gateway.verifyNotification(signedIpn());
    const repeat = gateway.verifyNotification(signedIpn({ responseTime: 1764385399999 }));
    const failed = gateway.verifyNotification(signedIpn({ resultCode: 1006, transId: 0 }));

    expect(repeat.dedupKey).toBe(first.dedupKey);
    expect(failed.dedupKey).not.toBe(first.dedupKey);
    expect(failed.status).toBe('FAILED');
  });

  it('creates a signed link that expires with the attempt', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T10:01:00.000Z'));
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        resultCode: 0,
        partnerCode: 'MOMOTEST01',
        orderId: 'FS2611-7K3QZD-ABC234',
        amount: 230000,
        payUrl: 'https://test-payment.momo.vn/v2/gateway/pay?t=abc',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const url = await gateway.createPaymentLink({
      paymentId: 'payment-1',
      gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
      orderNumber: 'FS2611-7K3QZD',
      amount: 230_000n,
      createdAt: new Date('2026-11-29T10:01:00.000Z'),
      expiresAt: new Date('2026-11-29T10:10:00.000Z'),
      clientIp: '203.0.113.9',
    });
    vi.useRealTimers();

    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string) as Record<string, unknown>;
    const data = [
      'accessKey=merchant-access-key',
      'amount=230000',
      'extraData=',
      'ipnUrl=https://api.example.test/api/v1/webhooks/momo/ipn',
      'orderId=FS2611-7K3QZD-ABC234',
      'orderInfo=Thanh toan don hang FS2611-7K3QZD',
      'partnerCode=MOMOTEST01',
      'redirectUrl=https://shop.example.test/payment/return?paymentId=payment-1',
      `requestId=${String(body.requestId)}`,
      'requestType=captureWallet',
    ].join('&');
    expect(body).toMatchObject({ amount: 230000, orderExpireTime: 9, signature: sha256(data) });
    expect(body).not.toHaveProperty('accessKey');
    expect(body.requestId).not.toBe('FS2611-7K3QZD-ABC234');
    expect(url).toBe('https://test-payment.momo.vn/v2/gateway/pay?t=abc');
  });

  it('refuses a create response that does not match or a link outside momo.vn', async () => {
    const reply = {
      resultCode: 0,
      partnerCode: 'MOMOTEST01',
      orderId: 'FS2611-7K3QZD-ABC234',
      amount: 230000,
      payUrl: 'https://evil.example/pay',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(reply)));
    const request = {
      paymentId: 'payment-1',
      gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
      orderNumber: 'FS2611-7K3QZD',
      amount: 230_000n,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
      clientIp: '203.0.113.9',
    };

    await expect(gateway.createPaymentLink(request)).rejects.toThrow(UnavailableError);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...reply, resultCode: 22 })));
    await expect(gateway.createPaymentLink(request)).rejects.toThrow(UnavailableError);
  });

  it('queries status with a signed request and checks the response belongs to the payment', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ...signedIpn(), resultCode: 1000, transId: 0 }))
      .mockResolvedValueOnce(Response.json({ ...signedIpn(), orderId: 'SOMETHING-ELSE' }));
    vi.stubGlobal('fetch', fetchMock);
    const lookup = { gatewayTxnRef: 'FS2611-7K3QZD-ABC234', orderNumber: 'FS2611-7K3QZD', createdAt: new Date() };

    await expect(gateway.queryPayment(lookup)).resolves.toMatchObject({ status: 'PENDING' });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string) as Record<string, string>;
    const data = `accessKey=merchant-access-key&orderId=FS2611-7K3QZD-ABC234&partnerCode=MOMOTEST01&requestId=${body.requestId}`;
    expect(body.signature).toBe(sha256(data));
    await expect(gateway.queryPayment(lookup)).rejects.toThrow(UnavailableError);
  });
});
