import type { SuitCandidate, SuitComponentLink } from '#src/modules/catalog/product/models/suit.rules.js';

/**
 * Bảng `suit_components`: các món của Bộ vest (BR-CAT-26.2). Thứ tự khoá: món trước, Bộ vest sau. Hàm khoá cần giao dịch
 * đang mở.
 */
export abstract class SuitComponentRepository {
  abstract listLinks(suitId: string): Promise<SuitComponentLink[]>;
  /** Sản phẩm theo id, khoá `FOR SHARE` tới hết giao dịch: món không đổi loại, Giới tính hay trạng thái trong lúc liên kết. */
  abstract lockCandidatesForShare(productIds: string[]): Promise<SuitCandidate[]>;
  abstract replace(suitId: string, links: SuitComponentLink[]): Promise<void>;
  /** Id Bộ vest `ACTIVE` bật Hàng có sẵn đang liên kết món này, khoá `FOR UPDATE`, sắp theo id. */
  abstract lockActiveReadyToWearSuitsUsing(componentId: string): Promise<string[]>;
  /** Sản phẩm đang là món của ít nhất một Bộ vest. */
  abstract isComponent(productId: string): Promise<boolean>;
  /** Bộ vest đã liên kết ít nhất một món. */
  abstract hasComponents(suitId: string): Promise<boolean>;
  /** Sản phẩm có Biến thể nào (kể cả `ARCHIVED`): không đổi sang Bộ vest được (BR-CAT-26.1). */
  abstract hasVariants(productId: string): Promise<boolean>;
}
