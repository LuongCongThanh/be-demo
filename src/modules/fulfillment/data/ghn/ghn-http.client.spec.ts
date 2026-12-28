import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { GhnHttpClient } from '#src/modules/fulfillment/data/ghn/ghn-http.client.js';
import { GhnAccessDeniedError, type GhnFeeRequest, type GhnOrderRequest } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';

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
  // Mỗi lần gọi một Response mới: body chỉ đọc được một lần.
  const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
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

    await expect(client().createOrder(REQUEST)).resolves.toEqual({
      ok: false,
      rejected: 'PHONE_INVALID: Số điện thoại không hợp lệ',
      mayBeAddress: false,
    });
  });

  it.each([
    [400, 'USER_ERR_COMMON', true],
    [400, 'ROUTE_NOT_FOUND_SERVICE', true],
    [400, undefined, true],
    [400, 'PHONE_INVALID', false],
    [400, 'CLIENT_NOT_OWNER_OF_SHOP', false],
    [400, 'SERVICE_NOT_FOUND_CONFIG_FEE', false],
    [401, undefined, false],
    [403, undefined, false],
  ])('US-1004: HTTP %i with code %s may be about the address: %s', async (status, codeMessage, mayBeAddress) => {
    answer(status, { code: status, message: 'sai', code_message: codeMessage });

    await expect(client().createOrder(REQUEST)).resolves.toMatchObject({ ok: false, mayBeAddress });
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

    await expect(client({ GHN_SHOP_ID: '885' }).createOrder(REQUEST)).resolves.toEqual({
      ok: false,
      rejected: 'GHN is not configured',
      mayBeAddress: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('GhnHttpClient.quoteFee', () => {
  const FEE_REQUEST: GhnFeeRequest = {
    ghnWardId: 1_003_646,
    address: '15 Thùy Vân, Phường Vũng Tàu, Hồ Chí Minh',
    weightGrams: 600,
    serviceTypeId: 2,
  };

  it('BR-SHP-01: asks the fee by GHN ward ID, weight and the default package size, and reads the total', async () => {
    const fetchMock = answer(200, { code: 200, message: 'Success', data: { total: 36_300, service_fee: 36_300 } });

    await expect(client().quoteFee(FEE_REQUEST)).resolves.toEqual({ ok: true, fee: 36_300 });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://ghn.test/shiip/public-api/v2/shipping-order/fee');
    expect(init.headers).toMatchObject({ Token: 'token-1', ShopId: '885' });
    expect(JSON.parse(init.body as string)).toEqual({
      is_new_to_address: true,
      to_ward_id_v2: 1_003_646,
      to_address_v2: '15 Thùy Vân, Phường Vũng Tàu, Hồ Chí Minh',
      service_type_id: 2,
      weight: 600,
      length: 25,
      width: 20,
      height: 8,
    });
  });

  it('BR-SHP-01: sends the package size of the shop when it is configured', async () => {
    const fetchMock = answer(200, { code: 200, data: { total: 36_300 } });

    await client({ ...CONFIG, GHN_PACKAGE_SIZE_CM: '40x30x12' }).quoteFee(FEE_REQUEST);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ length: 40, width: 30, height: 12 });
  });

  it('BR-SHP-02: waits for the fee as long as GHN_FEE_TIMEOUT (default 3s), not GHN_TIMEOUT', async () => {
    answer(200, { code: 200, data: { total: 36_300 } });
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await client({ ...CONFIG, GHN_TIMEOUT: '20s' }).quoteFee(FEE_REQUEST);
    await client({ ...CONFIG, GHN_FEE_TIMEOUT: '1500ms' }).quoteFee(FEE_REQUEST);
    await client({ ...CONFIG, GHN_TIMEOUT: '20s' })
      .createOrder(REQUEST)
      .catch(() => undefined);

    expect(timeout.mock.calls.map(([delay]) => delay)).toEqual([3_000, 1_500, 20_000]);
    timeout.mockRestore();
  });

  it('BR-SHP-02: a GHN 400 and a missing token are refusals with their reason', async () => {
    answer(400, { code: 400, message: 'Phường không hợp lệ', code_message: 'WARD_IS_INVALID' });
    await expect(client().quoteFee(FEE_REQUEST)).resolves.toEqual({ ok: false, rejected: 'WARD_IS_INVALID: Phường không hợp lệ' });

    await expect(client({ GHN_SHOP_ID: '885' }).quoteFee(FEE_REQUEST)).resolves.toEqual({ ok: false, rejected: 'GHN is not configured' });
  });

  it.each([
    ['HTTP 500', () => answer(500, { code: 500 })],
    ['HTTP 429', () => answer(429, {})],
    ['a body without a total', () => answer(200, { code: 200, data: {} })],
    ['a total of 0', () => answer(200, { code: 200, data: { total: 0 } })],
    ['a fractional total', () => answer(200, { code: 200, data: { total: 36_300.5 } })],
    ['a timeout', () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError')))],
  ])('BR-SHP-02: %s gives no fee', async (_case, arrange) => {
    arrange();

    await expect(client().quoteFee(FEE_REQUEST)).rejects.toBeInstanceOf(UnavailableError);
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

describe('GhnHttpClient.findOrder / findOrderByClientCode', () => {
  const DETAIL = { code: 200, message: 'Success', data: { order_code: 'LBK6YU', status: 'delivering', updated_date: '2026-12-24T03:15:00Z' } };

  it('BR-SHP-06: reads the status and its GHN time by GHN code and by order number, with the shop token', async () => {
    const fetchMock = answer(200, DETAIL);

    await expect(client().findOrder('LBK6YU')).resolves.toEqual({
      found: true,
      orderCode: 'LBK6YU',
      status: 'delivering',
      updatedAt: new Date('2026-12-24T03:15:00Z'),
    });
    await client().findOrderByClientCode('DH 240001');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://ghn.test/shiip/public-api/v2/shipping-order/detail?order_code=LBK6YU');
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ Token: 'token-1', ShopId: '885' });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://ghn.test/shiip/public-api/v2/shipping-order/detail-by-client-code?client_order_code=DH%20240001',
    );
  });

  it('BR-SHP-06: HTTP 400 means GHN has no such order for the shop', async () => {
    answer(400, { code: 400, message: 'Đơn hàng không tồn tại' });

    await expect(client().findOrderByClientCode('DH240001')).resolves.toEqual({ found: false });
  });

  it.each([
    ['HTTP 403', () => answer(403, { code: 403, message: 'Forbidden' }), CONFIG],
    ['HTTP 401', () => answer(401, { code: 401, message: 'Token invalid' }), CONFIG],
    ['a missing token', () => answer(200, DETAIL), { GHN_SHOP_ID: '885' }],
  ])('BR-SHP-06: %s is refused access, which retrying cannot fix', async (_case, arrange, config) => {
    arrange();

    await expect(client(config).findOrder('LBK6YU')).rejects.toBeInstanceOf(GhnAccessDeniedError);
  });

  it.each([
    ['HTTP 500', () => answer(500, { code: 500 })],
    ['HTTP 429', () => answer(429, {})],
    ['a body without status time', () => answer(200, { code: 200, data: { order_code: 'LBK6YU', status: 'delivering' } })],
    ['a network error', () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))],
  ])('BR-SHP-06: %s is a temporary failure to retry later', async (_case, arrange) => {
    arrange();

    await expect(client().findOrder('LBK6YU')).rejects.toBeInstanceOf(UnavailableError);
  });
});

describe('GhnHttpClient catalogue', () => {
  const row = (id: number, name: string, status = 1) => ({ _id: id, name, extension_names: [name.toLowerCase()], type: 'ward', status });

  it('US-1004: reads the 2-level provinces and keeps only active units, with their exact names', async () => {
    const fetchMock = answer(200, { code: 200, data: [row(1000001, 'Hồ Chí Minh'), row(1000002, 'Tỉnh Cũ', 2), row(1000003, 'Đã Xoá', 10)] });

    await expect(client().listProvinces()).resolves.toEqual([{ id: 1000001, name: 'Hồ Chí Minh', aliases: ['hồ chí minh'] }]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://ghn.test/shiip/public-api/v3/master-data/province/all?offset=0&limit=200');
    expect(init.headers).toMatchObject({ Token: 'token-1', ShopId: '885' });
  });

  it('US-1004: reads the next page of wards after a full page of 200', async () => {
    const pages = [Array.from({ length: 200 }, (_, n) => row(n + 1, `Phường ${n + 1}`)), [row(201, 'Phường 201')]];
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ code: 200, data: pages.shift() }))));
    vi.stubGlobal('fetch', fetchMock);

    await expect(client().listWards(1000001)).resolves.toHaveLength(201);

    expect(fetchMock.mock.calls.map(([url]) => String(url).split('?')[1])).toEqual([
      'province_id=1000001&offset=0&limit=200',
      'province_id=1000001&offset=200&limit=200',
    ]);
  });

  it('US-1004: an unknown province answers data null, which is an empty list', async () => {
    answer(200, { code: 200, message: 'Success', data: null });

    await expect(client().listWards(1)).resolves.toEqual([]);
  });

  it('US-1004: a refused token is access denied; a server error or a unit without id is unavailable', async () => {
    answer(401, { code: 401, message: 'Authorization header is required!' });
    await expect(client().listProvinces()).rejects.toBeInstanceOf(GhnAccessDeniedError);
    answer(500, {});
    await expect(client().listProvinces()).rejects.toBeInstanceOf(UnavailableError);
    answer(200, { code: 200, data: [{ name: 'Phường A', status: 1 }] });
    await expect(client().listWards(1)).rejects.toBeInstanceOf(UnavailableError);
  });
});
