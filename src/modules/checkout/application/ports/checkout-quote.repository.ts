import type { CheckoutQuote, NewCheckoutQuote } from '#src/modules/checkout/domain/checkout.model.js';

/** Bảng `checkout_quotes`. Tự tham gia giao dịch đang mở. */
export abstract class CheckoutQuoteRepository {
  abstract create(quote: NewCheckoutQuote): Promise<{ id: string }>;
  /**
   * `options.lockForUpdate` chạy `SELECT ... FOR UPDATE` dòng Tính thử trước khi đọc (khoá đầu tiên của
   * đặt đơn); chỉ dùng trong `TransactionRunner.run()`. `null` khi không có.
   */
  abstract findById(id: string, options?: { lockForUpdate?: boolean }): Promise<CheckoutQuote | null>;
}
