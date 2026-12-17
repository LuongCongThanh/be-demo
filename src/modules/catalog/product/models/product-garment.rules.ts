import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { GarmentType, type Fit, type Gender, type ProductStatus } from '#src/modules/catalog/product/models/product.model.js';

export interface GarmentState {
  garmentType: GarmentType | null;
  fit: Fit | null;
  gender: Gender;
  status: ProductStatus;
}

/** BR-CAT-22: Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ. */
export function assertGarmentGender({ garmentType, gender }: Pick<GarmentState, 'garmentType' | 'gender'>): void {
  if (garmentType && gender !== 'MEN' && gender !== 'WOMEN') {
    throw new InvalidInputError(`A product with garment type ${garmentType} must have gender MEN or WOMEN`);
  }
}

/** BR-CAT-22: Sản phẩm ACTIVE có Loại trang phục khác SUIT phải có Phom. */
export function assertPublishable({ garmentType, fit, status }: Pick<GarmentState, 'garmentType' | 'fit' | 'status'>): void {
  if (status === 'ACTIVE' && garmentType && garmentType !== GarmentType.SUIT && !fit) {
    throw new InvalidInputError(`An ACTIVE product with garment type ${garmentType} must have a fit`);
  }
}

export function assertGarmentState(state: GarmentState): void {
  assertGarmentGender(state);
  assertPublishable(state);
}
