import { InvalidInputError } from '#src/common/errors/business-errors.js';

/**
 * Ba Cấu hình vận hành Admin sửa được (US-1002, Ticket 89 AC12). Thời gian Giữ hàng và hạn link thanh toán là hằng số
 * (BR-INV-05); thông tin doanh nghiệp, chính sách là nội dung tĩnh của Frontend, không nằm ở đây.
 */
export const SETTING_KEYS = ['shipping.fallback_fee', 'shipping.free_threshold', 'cod.max_order_total'] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** Giá trị khi chưa có dòng: đúng hằng số checkout dùng trước Ticket 89 (Q5). Đơn vị VND. */
export const SETTING_DEFAULTS: Readonly<Record<SettingKey, number>> = {
  'shipping.fallback_fee': 30_000,
  'shipping.free_threshold': 500_000,
  'cod.max_order_total': 10_000_000,
};

/** `audit_logs.entity_type` của lần sửa cấu hình; `entity_id` là key (Q4). */
export const SETTING_AUDIT_ENTITY = 'setting';

export interface Setting {
  key: SettingKey;
  value: number;
  /** `null` khi chưa ai sửa: giá trị là mặc định. */
  updatedAt: Date | null;
  updatedBy: string | null;
}

/** Ba giá trị checkout đọc mỗi lần Tính thử và đặt đơn (Q6: không cache, một lookup PK). */
export interface OperationalSettings {
  shippingFallbackFee: number;
  freeShippingThreshold: number;
  codMaxOrderTotal: number;
}

/** Một dòng lịch sử sửa cấu hình, đọc từ `audit_logs`. `before`/`after` `null` khi lần sửa không đổi giá trị (Q12). */
export interface SettingChange {
  key: string;
  before: number | null;
  after: number | null;
  actorUserId: string | null;
  changedAt: Date;
}

export function assertSettingKey(key: string): SettingKey {
  if (!(SETTING_KEYS as readonly string[]).includes(key)) {
    throw new InvalidInputError(`Unknown setting "${key}"; editable settings: ${SETTING_KEYS.join(', ')}`);
  }
  return key as SettingKey;
}

/** Số tiền VND: số nguyên an toàn, không âm. */
export function assertSettingValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new InvalidInputError('value must be a whole number of VND from 0 to 9007199254740991');
  }
  return value;
}
