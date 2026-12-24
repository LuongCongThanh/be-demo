import { UnavailableError } from '#src/common/errors/business-errors.js';
import { GhnClient, type GhnCreateResult, type GhnOrderRequest } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';

/**
 * Câu trả lời của fake cho lần gọi tạo tiếp theo: thành công, từ chối hẳn (4xx), lỗi tạm thời, hoặc `lost`: GHN đã tạo
 * nhưng câu trả lời không về (timeout sau khi GHN ghi).
 */
export type FakeGhnAnswer = { kind: 'created' } | { kind: 'lost' } | { kind: 'rejected'; message: string } | { kind: 'unavailable'; message: string };

/**
 * Fake GHN: idempotent theo `clientOrderCode` như GHN thật (gửi lại trả mã cũ). Ghi lại mọi request để spec kiểm.
 * `answers` dùng lần lượt; hết thì tạo thành công.
 */
export class FakeGhnClient extends GhnClient {
  readonly createRequests: GhnOrderRequest[] = [];
  readonly cancelRequests: string[] = [];
  readonly answers: FakeGhnAnswer[] = [];
  /** Kết quả huỷ trả về; `false` giống Vận đơn GHN đã lấy hàng. */
  cancelAllowed = true;
  private readonly created = new Map<string, string>();

  /** `codePrefix`: mã GHN là `<prefix><n>`; spec e2e chạy song song dùng tiền tố riêng vì `ghn_order_code` là UK. */
  constructor(private readonly codePrefix = 'GHN') {
    super();
  }

  createOrder(request: GhnOrderRequest): Promise<GhnCreateResult> {
    this.createRequests.push(request);
    const answer = this.answers.shift() ?? { kind: 'created' };
    if (answer.kind === 'unavailable') return Promise.reject(new UnavailableError(answer.message));
    if (answer.kind === 'rejected') return Promise.resolve({ ok: false, rejected: answer.message });
    const orderCode = this.created.get(request.clientOrderCode) ?? `${this.codePrefix}${this.created.size + 1}`;
    this.created.set(request.clientOrderCode, orderCode);
    if (answer.kind === 'lost') return Promise.reject(new UnavailableError('GHN is unavailable'));
    return Promise.resolve({ ok: true, orderCode, totalFee: 22_000 });
  }

  cancelOrder(orderCode: string): Promise<boolean> {
    this.cancelRequests.push(orderCode);
    return Promise.resolve(this.cancelAllowed);
  }

  /** Số Vận đơn khác nhau GHN đã tạo. */
  get createdCount(): number {
    return this.created.size;
  }
}
