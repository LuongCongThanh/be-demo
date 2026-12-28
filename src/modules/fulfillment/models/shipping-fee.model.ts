/** Câu hỏi phí ship của một đơn (BR-SHP-01). `fallbackFee`: Phí ship dự phòng Admin cấu hình, caller đọc (ADR 0036). */
export interface ShippingFeeRequest {
  wardCode: string;
  /** Địa chỉ chi tiết Người mua nhập, chưa có phường và tỉnh. */
  address: string;
  /** Tổng cân nặng: cân nặng Sản phẩm × số lượng. */
  weightGrams: number;
  /** VND. */
  fallbackFee: number;
}

/** Phí ship VND; `isFallback` khi là Phí ship dự phòng vì không có phí của GHN (BR-SHP-02). */
export interface ShippingFee {
  fee: number;
  isFallback: boolean;
}
