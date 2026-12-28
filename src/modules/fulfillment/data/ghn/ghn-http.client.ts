import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ms from 'ms';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import type { GhnUnit } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import {
  GhnAccessDeniedError,
  GhnClient,
  type GhnCreateResult,
  type GhnFeeRequest,
  type GhnFeeResult,
  type GhnOrderLookup,
  type GhnOrderRequest,
} from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';

const CREATE_PATH = '/shiip/public-api/v2/shipping-order/create';
const FEE_PATH = '/shiip/public-api/v2/shipping-order/fee';
const CANCEL_PATH = '/shiip/public-api/v2/switch-status/cancel';
const DETAIL_PATH = '/shiip/public-api/v2/shipping-order/detail';
const DETAIL_BY_CLIENT_CODE_PATH = '/shiip/public-api/v2/shipping-order/detail-by-client-code';
const PROVINCES_PATH = '/shiip/public-api/v3/master-data/province/all';
const WARDS_PATH = '/shiip/public-api/v3/master-data/ward/all-by-province-id';
/** GHN trả tối đa 200 dòng mỗi lần; tỉnh lớn nhất có 168 phường (tài liệu GHN, 12/2026). */
const CATALOGUE_PAGE = 200;
const MAX_CATALOGUE_PAGES = 10;
const GHN_UNIT_ACTIVE = 1;
const DEFAULT_URL = 'https://dev-online-gateway.ghn.vn';
const DEFAULT_TIMEOUT = '10s';
/** Người mua chờ câu trả lời này nên hạn ngắn hơn `GHN_TIMEOUT` (08-operations §15). */
const DEFAULT_FEE_TIMEOUT = '3s';
/** Dài x rộng x cao của gói mặc định, cm (BR-SHP-01): số trong ví dụ của GHN, chủ shop thay sau khi mua hộp. */
const DEFAULT_PACKAGE_SIZE = '25x20x8';
const DEFAULT_REQUIRED_NOTE = 'CHOXEMHANGKHONGTHU';
/** Shop trả phí ship cho GHN; người nhận chỉ trả `cod_amount` (BR-SHP-07). */
const SHOP_PAYS = 1;
/** `code_message` của API tạo đơn chắc chắn không do địa chỉ (tài liệu GHN, Create Order → Error Codes). */
const NOT_ADDRESS_CODES = new Set(['PHONE_INVALID', 'CLIENT_NOT_OWNER_OF_SHOP', 'SERVICE_NOT_FOUND_CONFIG_FEE']);

type GhnAnswer = { kind: 'ok'; data: unknown } | { kind: 'rejected'; reason: string; status: number | null; code: string | null };

/** Adapter HTTP của API GHN (`sources/research.md`): header `Token`, `ShopId`; địa chỉ 2 cấp. */
@Injectable()
export class GhnHttpClient extends GhnClient {
  private readonly logger = new Logger(GhnHttpClient.name);

  constructor(private readonly config: ConfigService) {
    super();
  }

  async createOrder(request: GhnOrderRequest): Promise<GhnCreateResult> {
    const answer = await this.send('POST', CREATE_PATH, {
      payment_type_id: SHOP_PAYS,
      required_note: this.config.get<string>('GHN_REQUIRED_NOTE')?.trim() || DEFAULT_REQUIRED_NOTE,
      client_order_code: request.clientOrderCode,
      to_name: request.toName,
      to_phone: request.toPhone,
      to_address: request.toAddress,
      to_ward_name: request.toWardName,
      to_province_name: request.toProvinceName,
      is_new_to_address: true,
      weight: request.weightGrams,
      service_type_id: request.serviceTypeId,
      cod_amount: request.codAmount,
      items: request.items,
    });
    if (answer.kind === 'rejected') {
      const mayBeAddress = answer.status === 400 && !NOT_ADDRESS_CODES.has(answer.code ?? '');
      return { ok: false, rejected: answer.reason, mayBeAddress };
    }
    const data = isRecord(answer.data) ? answer.data : {};
    if (typeof data.order_code !== 'string' || data.order_code === '') throw new UnavailableError('GHN returned no order code');
    return { ok: true, orderCode: data.order_code, totalFee: typeof data.total_fee === 'number' ? data.total_fee : null };
  }

  async quoteFee(request: GhnFeeRequest): Promise<GhnFeeResult> {
    const [length, width, height] = (this.config.get<string>('GHN_PACKAGE_SIZE_CM') || DEFAULT_PACKAGE_SIZE).split('x').map(Number);
    const body = {
      is_new_to_address: true,
      to_ward_id_v2: request.ghnWardId,
      to_address_v2: request.address,
      service_type_id: request.serviceTypeId,
      weight: request.weightGrams,
      length,
      width,
      height,
    };
    const answer = await this.send('POST', FEE_PATH, body, this.duration('GHN_FEE_TIMEOUT', DEFAULT_FEE_TIMEOUT));
    if (answer.kind === 'rejected') return { ok: false, rejected: answer.reason };
    const total = isRecord(answer.data) ? answer.data.total : null;
    if (!Number.isSafeInteger(total) || (total as number) <= 0) throw new UnavailableError('GHN returned no shipping fee');
    return { ok: true, fee: total as number };
  }

  async cancelOrder(orderCode: string): Promise<boolean> {
    const answer = await this.send('POST', CANCEL_PATH, { order_codes: [orderCode] });
    if (answer.kind === 'rejected') return false;
    const rows = Array.isArray(answer.data) ? answer.data : [];
    return rows.some((row) => isRecord(row) && row.order_code === orderCode && row.result === true);
  }

  findOrder(orderCode: string): Promise<GhnOrderLookup> {
    return this.lookUp(`${DETAIL_PATH}?order_code=${encodeURIComponent(orderCode)}`);
  }

  findOrderByClientCode(clientOrderCode: string): Promise<GhnOrderLookup> {
    return this.lookUp(`${DETAIL_BY_CLIENT_CODE_PATH}?client_order_code=${encodeURIComponent(clientOrderCode)}`);
  }

  listProvinces(): Promise<GhnUnit[]> {
    return this.listUnits(`${PROVINCES_PATH}?`);
  }

  listWards(ghnProvinceId: number): Promise<GhnUnit[]> {
    return this.listUnits(`${WARDS_PATH}?province_id=${ghnProvinceId}&`);
  }

  /** Đọc hết các trang của một danh mục; `data: null` (tỉnh lạ) là danh sách rỗng. */
  private async listUnits(pathWithQuery: string): Promise<GhnUnit[]> {
    const units: GhnUnit[] = [];
    for (let page = 0; page < MAX_CATALOGUE_PAGES; page += 1) {
      const answer = await this.send('GET', `${pathWithQuery}offset=${page * CATALOGUE_PAGE}&limit=${CATALOGUE_PAGE}`);
      if (answer.kind === 'rejected') throw new GhnAccessDeniedError(answer.reason);
      const rows = Array.isArray(answer.data) ? answer.data : [];
      units.push(...rows.filter((row) => isRecord(row) && row.status === GHN_UNIT_ACTIVE).map(toGhnUnit));
      if (rows.length < CATALOGUE_PAGE) return units;
    }
    throw new UnavailableError('GHN catalogue does not end');
  }

  /** 400 = GHN không có đơn cho shop (trang Order Info); 4xx khác hay thiếu cấu hình = bị từ chối quyền. */
  private async lookUp(pathWithQuery: string): Promise<GhnOrderLookup> {
    const answer = await this.send('GET', pathWithQuery);
    if (answer.kind === 'rejected') {
      if (answer.status === 400) return { found: false };
      throw new GhnAccessDeniedError(answer.reason);
    }
    const data = isRecord(answer.data) ? answer.data : {};
    const updatedAt = typeof data.updated_date === 'string' ? new Date(data.updated_date) : null;
    if (typeof data.order_code !== 'string' || typeof data.status !== 'string' || !updatedAt || Number.isNaN(updatedAt.getTime())) {
      throw new UnavailableError('GHN returned an order without code, status or update time');
    }
    return { found: true, orderCode: data.order_code, status: data.status, updatedAt };
  }

  /**
   * GHN trả lời 2xx → `ok`; 4xx trừ 408/429 → `rejected` (gửi lại vẫn bị từ chối); thiếu cấu hình cũng `rejected`.
   * Mạng lỗi, timeout, 408, 429, 5xx hay body lạ → `UnavailableError`: chưa biết GHN đã làm chưa.
   */
  private async send(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
    timeoutMs = this.duration('GHN_TIMEOUT', DEFAULT_TIMEOUT),
  ): Promise<GhnAnswer> {
    const token = this.config.get<string>('GHN_TOKEN')?.trim();
    const shopId = this.config.get<string>('GHN_SHOP_ID')?.trim();
    if (!token || !shopId) {
      this.logger.error(`GHN configuration: ${token ? 'GHN_SHOP_ID' : 'GHN_TOKEN'} is missing`);
      return { kind: 'rejected', reason: 'GHN is not configured', status: null, code: null };
    }
    const base = this.config.get<string>('GHN_API_URL')?.trim() || DEFAULT_URL;
    let response: Response;
    try {
      response = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
        method,
        headers: { 'content-type': 'application/json', Token: token, ShopId: shopId },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new UnavailableError('GHN is unavailable', { cause: error });
    }
    const parsed: unknown = await response.json().catch(() => null);
    if (response.ok && isRecord(parsed)) return { kind: 'ok', data: parsed.data };
    if (isDefinitive(response.status)) {
      const code = isRecord(parsed) && typeof parsed.code_message === 'string' ? parsed.code_message : null;
      return { kind: 'rejected', reason: rejectionOf(parsed, response.status), status: response.status, code };
    }
    throw new UnavailableError(`GHN returned HTTP ${response.status}`);
  }

  private duration(name: 'GHN_TIMEOUT' | 'GHN_FEE_TIMEOUT', fallback: ms.StringValue): number {
    const parsed = ms((this.config.get<string>(name)?.trim() || fallback) as ms.StringValue);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : ms(fallback);
  }
}

function isDefinitive(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** `code_message` (ví dụ `PHONE_INVALID`) và lời GHN, để Staff biết sửa gì. */
function rejectionOf(body: unknown, status: number): string {
  if (!isRecord(body)) return `GHN rejected the request (HTTP ${status})`;
  const code = typeof body.code_message === 'string' ? body.code_message : `HTTP ${status}`;
  const message = typeof body.message === 'string' ? body.message : 'rejected';
  return `${code}: ${message}`;
}

function toGhnUnit(row: Record<string, unknown>): GhnUnit {
  if (!Number.isInteger(row._id) || typeof row.name !== 'string') throw new UnavailableError('GHN returned a unit without id or name');
  const aliases = Array.isArray(row.extension_names) ? row.extension_names.filter((alias) => typeof alias === 'string') : [];
  return { id: row._id as number, name: row.name, aliases };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
