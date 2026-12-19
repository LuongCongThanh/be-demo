/** Trạng thái hiện/ẩn của một Vải, đọc khi thêm Vải vào danh sách (BR-CAT-24.3). */
export interface FabricVisibility {
  id: string;
  isHidden: boolean;
}

/** Bảng `product_fabrics`: danh sách Vải chọn được của Sản phẩm May đo (BR-CAT-25.2). */
export abstract class ProductFabricRepository {
  abstract listFabricIds(productId: string): Promise<string[]>;
  /**
   * Vải theo id, khoá `FOR SHARE` tới hết giao dịch: lần ẩn Vải đồng thời chờ lần thêm này ghi xong rồi mới kiểm các Sản
   * phẩm đang dùng Vải. Cần giao dịch đang mở.
   */
  abstract lockFabricsForShare(fabricIds: string[]): Promise<FabricVisibility[]>;
  abstract replace(productId: string, fabricIds: string[]): Promise<void>;
  /** Id Sản phẩm `ACTIVE` bật May đo có Vải trong danh sách, khoá `FOR UPDATE`. Cần giao dịch đang mở. */
  abstract lockActiveBespokeProductsListing(fabricId: string): Promise<string[]>;
}
