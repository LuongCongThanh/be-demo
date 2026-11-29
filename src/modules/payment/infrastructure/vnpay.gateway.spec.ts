import { createHmac } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError, UnavailableError } from '#src/common/errors/business-errors.js';
import { PaymentGatewayConfig } from '#src/modules/payment/infrastructure/payment-gateway-config.js';
import { VnpayGateway } from '#src/modules/payment/infrastructure/vnpay.gateway.js';
import {
  signVnpayParams,
  vnpayDate,
  vnpayStatus,
  type VnpayParams,
} from '#src/modules/payment/infrastructure/vnpay-protocol.js';

const SECRET = 'vnpay-test-secret';
const env: Record<string, string> = {
  VNPAY_TMN_CODE: 'TMN00001',
  VNPAY_HASH_SECRET: SECRET,
  PUBLIC_API_URL: 'https://api.example.test',
  FRONTEND_URL: 'https://shop.example.test',
};
const gateway = new VnpayGateway(
  new PaymentGatewayConfig({ get: (key: string) => env[key] } as unknown as ConfigService),
);
const sha512 = (data: string) => createHmac('sha512', SECRET).update(data, 'utf8').digest('hex');

function signedIpn(overrides: VnpayParams = {}): VnpayParams {
  const params: VnpayParams = {
    vnp_TmnCode: 'TMN00001',
    vnp_TxnRef: 'FS2611-7K3QZD-ABC234',
    vnp_Amount: '23000000',
    vnp_TransactionNo: '14012345',
    vnp_ResponseCode: '00',
    vnp_TransactionStatus: '00',
    vnp_OrderInfo: 'Thanh toan don hang FS2611-7K3QZD',
    ...overrides,
  };
  return { ...params, vnp_SecureHash: signVnpayParams(params, SECRET) };
}

const lookup = {
  gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
  orderNumber: 'FS2611-7K3QZD',
  createdAt: new Date('2026-11-29T03:01:00.000Z'),
};

describe('vnpay protocol', () => {
  it('signs payment params sorted by name as a query string, without the hash fields', () => {
    const params = { vnp_TxnRef: 'A 1', vnp_Amount: '100', vnp_SecureHash: 'ignored' };
    expect(signVnpayParams(params, SECRET)).toBe(sha512('vnp_Amount=100&vnp_TxnRef=A+1'));
  });

  it('formats dates as yyyyMMddHHmmss in Vietnam time', () => {
    expect(vnpayDate(new Date('2026-11-29T17:05:09.000Z'))).toBe('20261130000509');
  });

  it.each([
    ['00', '00', 'CAPTURED'],
    ['00', '24', 'FAILED'],
    ['01', '00', 'PENDING'],
    ['07', '00', 'PENDING'],
    ['02', '00', 'FAILED'],
  ] as const)('transaction status %s with response %s is %s', (transactionStatus, responseCode, expected) => {
    expect(vnpayStatus(transactionStatus, responseCode)).toBe(expected);
  });
});

describe('VnpayGateway', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('builds a signed link whose create date is the attempt creation time', () => {
    const url = new URL(
      gateway.createPaymentLink({
        paymentId: 'payment-1',
        gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
        orderNumber: 'FS2611-7K3QZD',
        amount: 230_000n,
        createdAt: lookup.createdAt,
        expiresAt: new Date('2026-11-29T03:10:00.000Z'),
        clientIp: '203.0.113.9',
      }),
    );
    const params = Object.fromEntries(url.searchParams);

    expect(params).toMatchObject({
      vnp_Amount: '23000000',
      vnp_CreateDate: '20261129100100',
      vnp_ExpireDate: '20261129101000',
      vnp_ReturnUrl: 'https://shop.example.test/payment/return?paymentId=payment-1',
    });
    expect(params.vnp_SecureHash).toBe(signVnpayParams(params, SECRET));
  });

  it('reads a captured IPN in VND', () => {
    expect(gateway.verifyNotification(signedIpn())).toMatchObject({
      gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
      status: 'CAPTURED',
      amountCaptured: 230_000n,
      gatewayTxnId: '14012345',
    });
  });

  it('rejects a tampered IPN or one for another merchant', () => {
    expect(() => gateway.verifyNotification({ ...signedIpn(), vnp_Amount: '100' })).toThrow(InvalidInputError);
    expect(() => gateway.verifyNotification(signedIpn({ vnp_TmnCode: 'OTHER' }))).toThrow(InvalidInputError);
    expect(() => gateway.verifyNotification('not an object')).toThrow(InvalidInputError);
  });

  it('queries with a JSON body signed over the fixed querydr field order', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(signedQueryResponse({})));
    vi.stubGlobal('fetch', fetchMock);

    await gateway.queryPayment(lookup);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as VnpayParams;
    expect(url).toBe('https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');
    expect(init.headers).toEqual({ 'content-type': 'application/json' });
    expect(body.vnp_TransactionDate).toBe('20261129100100');
    const data = [
      body.vnp_RequestId,
      '2.1.0',
      'querydr',
      'TMN00001',
      'FS2611-7K3QZD-ABC234',
      '20261129100100',
      body.vnp_CreateDate,
      '127.0.0.1',
      'Truy van don hang FS2611-7K3QZD',
    ].join('|');
    expect(body.vnp_SecureHash).toBe(sha512(data));
  });

  it('accepts a signed querydr response and gives the IPN dedup key for the same result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(signedQueryResponse({}))));

    const queried = await gateway.queryPayment(lookup);

    expect(queried).toMatchObject({ status: 'CAPTURED', amountCaptured: 230_000n });
    expect(queried.dedupKey).toBe(gateway.verifyNotification(signedIpn()).dedupKey);
  });

  it('treats an unknown transaction as pending and a badly signed response as unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(signedQueryResponse({ vnp_ResponseCode: '91' }))));
    await expect(gateway.queryPayment(lookup)).resolves.toMatchObject({ status: 'PENDING' });

    const forged = { ...signedQueryResponse({}), vnp_Amount: '100' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(forged)));
    await expect(gateway.queryPayment(lookup)).rejects.toThrow(UnavailableError);
  });
});

function signedQueryResponse(overrides: VnpayParams): VnpayParams {
  const fields: VnpayParams = {
    vnp_ResponseId: 'resp-1',
    vnp_Command: 'querydr',
    vnp_ResponseCode: '00',
    vnp_Message: 'QueryDR Success',
    vnp_TmnCode: 'TMN00001',
    vnp_TxnRef: 'FS2611-7K3QZD-ABC234',
    vnp_Amount: '23000000',
    vnp_BankCode: 'NCB',
    vnp_PayDate: '20261129100300',
    vnp_TransactionNo: '14012345',
    vnp_TransactionType: '01',
    vnp_TransactionStatus: '00',
    vnp_OrderInfo: 'Thanh toan don hang FS2611-7K3QZD',
    vnp_PromotionCode: '',
    vnp_PromotionAmount: '',
    ...overrides,
  };
  const order = Object.keys(fields);
  return { ...fields, vnp_SecureHash: sha512(order.map((key) => fields[key]).join('|')) };
}
