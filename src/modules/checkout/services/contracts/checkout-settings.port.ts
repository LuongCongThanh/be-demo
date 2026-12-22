/** Ba Cấu hình vận hành checkout dùng khi tính (VND). */
export interface CheckoutSettingsValues {
  shippingFallbackFee: number;
  freeShippingThreshold: number;
  codMaxOrderTotal: number;
}

/**
 * Port của checkout đọc Cấu hình vận hành (Ticket 89 AC11, ADR 0036). `administration` cài nó tại composition root
 * (`src/composition/checkout-settings.module.ts`), nên checkout không import module đó. Đọc mỗi lần, không cache.
 */
export abstract class CheckoutSettings {
  abstract getOperationalSettings(): Promise<CheckoutSettingsValues>;
}
