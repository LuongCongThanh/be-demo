import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { GhnHttpClient } from '#src/modules/fulfillment/data/ghn/ghn-http.client.js';
import type { GhnOrderRequest } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';

const CONFIG = { GHN_API_URL: 'https://ghn.test/', GHN_TOKEN: 'token-1', GHN_SHOP_ID: '885' };

const REQUEST: GhnOrderRequest = {
  clientOrderCode: 'DH240001',
  toName: 'Nguyễn Văn A',
  toPhone: '0901234567',
  toAddress: '12 Lê Lợi',
  toWardName: 'Phường Sài Gòn',
  toProvinceName: 'Thành phố Hồ Chí Minh',
  weightGrams: 1_200,
  serviceTypeId: 2,
  codAmount: 700_000,
  items: [{ name: 'Áo sơ mi', code: 'SKU-1', quantity: 2, price: 350_000 }],
};

function client(config: Record<string, string> = CONFIG) {
  return new GhnHttpClient(new ConfigService(config));
}

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GhnHttpClient.createOrder', () => {
  it('BR-SHP-05: posts a 2-level address order with the shop token and reads the order code and fee', async () => {
    const fetchMock = answer(200, { code: 200, message: 'Success', data: { order_code: 'LBK6YU', total_fee: 33_000 } });

    await expect(client().createOrder(REQUEST)).resolves.toEqual({ ok: true, orderCode: 'LBK6YU', totalFee: 33_000 });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://ghn.test/shiip/public-api/v2/shipping-order/create');
    expect(init.headers).toMatchObject({ Token: 'token-1', ShopId: '885' });
    expect(JSON.parse(init.body as string)).toEqual({
      payment_type_id: 1,
      required_note: 'CHOXEMHANGKHONGTHU',
      client_order_code: 'DH240001',
      to_name: 'Nguyễn Văn A',
      to_phone: '0901234567',
      to_address: '12 Lê Lợi',
      to_ward_name: 'Phường Sài Gòn',
      to_province_name: 'Thành phố Hồ Chí Minh',
      is_new_to_address: true,
      weight: 1_200,
      service_type_id: 2,
      cod_amount: 700_000,
      items: REQUEST.items,
    });
  });

  it('BR-SHP-05: a GHN 400 is a definitive rejection carrying its code_message', async () => {
    answer(400, { code: 400, message: 'Số điện thoại không hợp lệ', code_message: 'PHONE_INVALID' });

    await expect(client().createOrder(REQUEST)).resolves.toEqual({ ok: false, rejected: 'PHONE_INVALID: Số điện thoại không hợp lệ' });
  });

  it.each([408, 429, 500, 503])('BR-SHP-05: HTTP %i leaves the outcome unknown', async (status) => {
    answer(status, { code: status, message: 'busy' });

    await expect(client().createOrder(REQUEST)).rejects.toBeInstanceOf(UnavailableError);
  });

  it('BR-SHP-05: a network error or timeout leaves the outcome unknown', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError')));

    await expect(client().createOrder(REQUEST)).rejects.toBeInstanceOf(UnavailableError);
  });

  it('BR-SHP-05: a success without an order code leaves the outcome unknown', async () => {
    answer(200, { code: 200, data: {} });

    await expect(client().createOrder(REQUEST)).rejects.toBeInstanceOf(UnavailableError);
  });

  it('BR-SHP-05: a missing token is rejected without calling GHN, so the order gets a flag', async () => {
    const fetchMock = answer(200, {});

    await expect(client({ GHN_SHOP_ID: '885' }).createOrder(REQUEST)).resolves.toEqual({ ok: false, rejected: 'GHN is not configured' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('GhnHttpClient.cancelOrder', () => {
  it('Mục 4.5: reads the per-order result GHN returns', async () => {
    const fetchMock = answer(200, { code: 200, data: [{ order_code: 'LBK6YU', result: true, message: 'OK' }] });

    await expect(client().cancelOrder('LBK6YU')).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://ghn.test/shiip/public-api/v2/switch-status/cancel');
    expect(JSON.parse(init.body as string)).toEqual({ order_codes: ['LBK6YU'] });
  });

  it('Mục 4.5: a picked-up shipment is not cancelled', async () => {
    answer(200, { code: 200, data: [{ order_code: 'LBK6YU', result: false, message: 'Đơn đã lấy' }] });

    await expect(client().cancelOrder('LBK6YU')).resolves.toBe(false);
  });
});
