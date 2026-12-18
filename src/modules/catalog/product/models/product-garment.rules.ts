import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { GarmentType, Gender } from '#src/modules/catalog/product/models/product.model.js';

export interface GarmentState {
  garmentType: GarmentType | null;
  gender: Gender;
}

/**
 * BR-CAT-22: Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ. Phom của Hàng có sẵn kiểm cùng điều kiện
 * đăng bán ở `product-offering.rules.ts` (BR-CAT-20.2).
 */
export function assertGarmentGender({ garmentType, gender }: GarmentState): void {
  if (garmentType && gender !== 'MEN' && gender !== 'WOMEN') {
    throw new InvalidInputError(`A product with garment type ${garmentType} must have gender MEN or WOMEN`);
  }
}
