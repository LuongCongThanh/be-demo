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

/**
 * Câu trả lời của fake cho lần gọi tạo tiếp theo: thành công, từ chối hẳn (4xx), lỗi tạm thời, hoặc `lost`: GHN đã tạo
 * nhưng câu trả lời không về (timeout sau khi GHN ghi).
 */
export type FakeGhnAnswer =
  { kind: 'created' } | { kind: 'lost' } | { kind: 'rejected'; message: string; mayBeAddress?: boolean } | { kind: 'unavailable'; message: string };

/** Câu trả lời của fake cho lần hỏi phí tiếp theo. */
export type FakeGhnFeeAnswer = { kind: 'fee'; fee: number } | { kind: 'rejected'; message: string } | { kind: 'unavailable'; message: string };

/**
 * Fake GHN: idempotent theo `clientOrderCode` như GHN thật (gửi lại trả mã cũ). Ghi lại mọi request để spec kiểm.
 * `answers` dùng lần lượt; hết thì tạo thành công.
 */
export class FakeGhnClient extends GhnClient {
  readonly createRequests: GhnOrderRequest[] = [];
  readonly feeRequests: GhnFeeRequest[] = [];
  /** Dùng lần lượt; hết thì phí là `fee`. */
  readonly feeAnswers: FakeGhnFeeAnswer[] = [];
  /** Phí ship VND khi `feeAnswers` rỗng; đổi giá trị để giả GHN đổi phí. */
  fee = 22_000;
  readonly cancelRequests: string[] = [];
  readonly answers: FakeGhnAnswer[] = [];
  /** Kết quả huỷ trả về; `false` giống Vận đơn GHN đã lấy hàng. */
  cancelAllowed = true;
  /** Lỗi cho các lần tra cứu tới, dùng lần lượt; hết thì GHN trả lời bình thường. */
  readonly lookupFailures: ('unavailable' | 'denied')[] = [];
  /** Như `lookupFailures` nhưng chỉ cho một request (`code:<mã GHN>` hoặc `client:<Mã đơn>`), dùng trước. */
  readonly lookupFailuresFor = new Map<string, ('unavailable' | 'denied')[]>();
  readonly lookups: string[] = [];
  /** Trạng thái GHN của từng mã GHN; mặc định `ready_to_pick` lúc `statusTime`. */
  readonly statuses = new Map<string, { status: string; updatedAt: Date }>();
  /** Danh mục 2 cấp của GHN; `lookupFailures` cũng áp cho hai hàm đọc danh mục. */
  readonly catalogue: { province: GhnUnit; wards: GhnUnit[] }[] = [];
  statusTime = new Date('2026-12-24T00:00:00.000Z');
  private readonly created = new Map<string, string>();

  /** `codePrefix`: mã GHN là `<prefix><n>`; spec e2e chạy song song dùng tiền tố riêng vì `ghn_order_code` là UK. */
  constructor(private readonly codePrefix = 'GHN') {
    super();
  }

  createOrder(request: GhnOrderRequest): Promise<GhnCreateResult> {
    this.createRequests.push(request);
    const answer = this.answers.shift() ?? { kind: 'created' };
    if (answer.kind === 'unavailable') return Promise.reject(new UnavailableError(answer.message));
    if (answer.kind === 'rejected') return Promise.resolve({ ok: false, rejected: answer.message, mayBeAddress: answer.mayBeAddress ?? false });
    const orderCode = this.created.get(request.clientOrderCode) ?? `${this.codePrefix}${this.created.size + 1}`;
    this.created.set(request.clientOrderCode, orderCode);
    if (answer.kind === 'lost') return Promise.reject(new UnavailableError('GHN is unavailable'));
    return Promise.resolve({ ok: true, orderCode, totalFee: 22_000 });
  }

  quoteFee(request: GhnFeeRequest): Promise<GhnFeeResult> {
    this.feeRequests.push(request);
    const answer = this.feeAnswers.shift() ?? { kind: 'fee', fee: this.fee };
    if (answer.kind === 'unavailable') return Promise.reject(new UnavailableError(answer.message));
    if (answer.kind === 'rejected') return Promise.resolve({ ok: false, rejected: answer.message });
    return Promise.resolve({ ok: true, fee: answer.fee });
  }

  cancelOrder(orderCode: string): Promise<boolean> {
    this.cancelRequests.push(orderCode);
    return Promise.resolve(this.cancelAllowed);
  }

  /** GHN đã có Vận đơn cho `clientOrderCode` (như tạo xong mà câu trả lời không về); trả mã GHN. */
  seed(clientOrderCode: string): string {
    const orderCode = this.created.get(clientOrderCode) ?? `${this.codePrefix}${this.created.size + 1}`;
    this.created.set(clientOrderCode, orderCode);
    return orderCode;
  }

  findOrder(orderCode: string): Promise<GhnOrderLookup> {
    return this.lookUp(`code:${orderCode}`, [...this.created.values()].includes(orderCode) ? orderCode : null);
  }

  findOrderByClientCode(clientOrderCode: string): Promise<GhnOrderLookup> {
    return this.lookUp(`client:${clientOrderCode}`, this.created.get(clientOrderCode) ?? null);
  }

  async listProvinces(): Promise<GhnUnit[]> {
    this.failIfAsked();
    return this.catalogue.map(({ province }) => province);
  }

  async listWards(ghnProvinceId: number): Promise<GhnUnit[]> {
    this.failIfAsked();
    return [...(this.catalogue.find(({ province }) => province.id === ghnProvinceId)?.wards ?? [])];
  }

  private failIfAsked(): void {
    const failure = this.lookupFailures.shift();
    if (failure === 'unavailable') throw new UnavailableError('GHN returned HTTP 500');
    if (failure === 'denied') throw new GhnAccessDeniedError('HTTP 401: Unauthorized');
  }

  private lookUp(request: string, orderCode: string | null): Promise<GhnOrderLookup> {
    this.lookups.push(request);
    const failure = this.lookupFailuresFor.get(request)?.shift() ?? this.lookupFailures.shift();
    if (failure === 'unavailable') return Promise.reject(new UnavailableError('GHN returned HTTP 500'));
    if (failure === 'denied') return Promise.reject(new GhnAccessDeniedError('HTTP 403: Forbidden'));
    if (!orderCode) return Promise.resolve({ found: false });
    const current = this.statuses.get(orderCode) ?? { status: 'ready_to_pick', updatedAt: this.statusTime };
    return Promise.resolve({ found: true, orderCode, ...current });
  }

  /** Số Vận đơn khác nhau GHN đã tạo. */
  get createdCount(): number {
    return this.created.size;
  }
}
