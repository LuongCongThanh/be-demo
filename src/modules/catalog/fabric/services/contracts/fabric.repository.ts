import type { Fabric, FabricChanges, FabricFilter, NewFabric } from '#src/modules/catalog/fabric/models/fabric.model.js';

/**
 * Bảng `fabrics` (BR-CAT-24). Mã trùng ném `ConflictError`; xoá Vải còn trong danh sách của một Sản phẩm ném
 * `ConflictError` (FK RESTRICT là chốt chặn, không cần đọc trước). Sửa id không tồn tại để `P2025` lên filter (404).
 */
export abstract class FabricRepository {
  /** Admin: mọi Vải, kể cả ẩn. */
  abstract list(): Promise<Fabric[]>;
  /** Storefront: chỉ Vải đang hiện, theo bộ lọc (BR-CAT-24.2, 24.3). */
  abstract listVisible(filter: FabricFilter): Promise<Fabric[]>;
  abstract find(id: string): Promise<Fabric | null>;
  abstract create(input: NewFabric): Promise<Fabric>;
  abstract update(id: string, changes: FabricChanges): Promise<Fabric>;
  abstract updateImage(id: string, storageKey: string | null): Promise<Fabric>;
  abstract delete(id: string): Promise<void>;
}
