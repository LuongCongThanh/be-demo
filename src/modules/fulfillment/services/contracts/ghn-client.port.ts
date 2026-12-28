import type { GhnUnit } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import type { ShipmentItem } from '#src/modules/fulfillment/models/shipment.model.js';

/** Đơn gửi GHN tạo Vận đơn, địa chỉ 2 cấp sau 07/2025 (`is_new_to_address`, tài liệu tạo đơn của GHN). */
export interface GhnOrderRequest {
  clientOrderCode: string;
  toName: string;
  toPhone: string;
  toAddress: string;
  toWardName: string;
  toProvinceName: string;
  weightGrams: number;
  serviceTypeId: 2 | 5;
  /** VND, 0 với đơn đã thanh toán online (BR-SHP-07). */
  codAmount: number;
  items: ShipmentItem[];
}

/** Câu hỏi phí ship, địa chỉ 2 cấp theo ID phường của GHN (tài liệu tính phí của GHN). */
export interface GhnFeeRequest {
  ghnWardId: number;
  /** Địa chỉ đầy đủ, có tên phường và tỉnh của GHN. */
  address: string;
  weightGrams: number;
  serviceTypeId: 2 | 5;
}

/** Tổng phí VND, hoặc lời GHN khi từ chối (HTTP 4xx trừ 408/429, thiếu cấu hình). */
export type GhnFeeResult = { ok: true; fee: number } | { ok: false; rejected: string };

/**
 * `rejected`: GHN từ chối hẳn (HTTP 4xx trừ 408/429), gửi lại y nguyên vẫn bị từ chối. `mayBeAddress`: GHN không có mã riêng
 * cho tên phường/tỉnh sai, nên `true` khi HTTP 400 không nói rõ lỗi ở SĐT, shop hay bảng phí.
 */
export type GhnCreateResult = { ok: true; orderCode: string; totalFee: number | null } | { ok: false; rejected: string; mayBeAddress: boolean };

/** Trạng thái hiện tại của một Vận đơn ở GHN; `found: false` khi GHN không có đơn đó cho shop (HTTP 400). */
export type GhnOrderLookup = { found: true; orderCode: string; status: string; updatedAt: Date } | { found: false };

/** GHN từ chối quyền tra cứu (401, 403, thiếu cấu hình): thử lại không giúp gì, cần người xử lý. */
export class GhnAccessDeniedError extends Error {}

/**
 * Port gọi API GHN. Lỗi tạm thời (timeout, mạng, 5xx, 408, 429) ném `UnavailableError`: chưa biết GHN đã tạo hay chưa,
 * nhưng gửi lại cùng `clientOrderCode` chỉ trả lại Vận đơn cũ nên thử lại an toàn.
 */
export abstract class GhnClient {
  abstract createOrder(request: GhnOrderRequest): Promise<GhnCreateResult>;
  /** Phí ship cho một gói kích thước mặc định (BR-SHP-01). Lỗi tạm thời → `UnavailableError`. */
  abstract quoteFee(request: GhnFeeRequest): Promise<GhnFeeResult>;
  /** `true` khi GHN đã huỷ (hoặc Vận đơn đã huỷ sẵn); `false` khi GHN không cho huỷ (đã lấy hàng). */
  abstract cancelOrder(orderCode: string): Promise<boolean>;
  /** Tra theo mã GHN (Đối soát). Lỗi tạm thời → `UnavailableError`; bị từ chối quyền → `GhnAccessDeniedError`. */
  abstract findOrder(orderCode: string): Promise<GhnOrderLookup>;
  /** Tra theo Mã đơn đã gửi khi tạo (`client_order_code`), để chốt Vận đơn `creation_unknown`. Lỗi như `findOrder`. */
  abstract findOrderByClientCode(clientOrderCode: string): Promise<GhnOrderLookup>;
  /** Tỉnh/thành 2 cấp đang hoạt động trong danh mục GHN. Lỗi như `findOrder`. */
  abstract listProvinces(): Promise<GhnUnit[]>;
  /** Phường/xã đang hoạt động của một tỉnh GHN; rỗng khi GHN không có tỉnh đó. Lỗi như `findOrder`. */
  abstract listWards(ghnProvinceId: number): Promise<GhnUnit[]>;
}
