/** Giá và tồn của các Biến thể ACTIVE; chưa nạp thì bỏ trống để khối Hàng có sẵn trả `null`. */
export interface ReadyToWearStats {
  /** Giá của từng Biến thể ACTIVE (Giá áp dụng ở storefront, Giá bán ở Admin), VND số nguyên. */
  prices: number[];
  /** Có ít nhất một Biến thể ACTIVE còn tồn khả dụng > 0. */
  inStock: boolean;
}
