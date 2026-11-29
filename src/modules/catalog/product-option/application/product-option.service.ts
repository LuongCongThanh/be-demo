import { Injectable } from '@nestjs/common';
import { ProductOptionRepository } from '#src/modules/catalog/product-option/application/ports/product-option.repository.js';
import type {
  Color,
  ColorChanges,
  NewColor,
  NewSize,
  Size,
  SizeChanges,
} from '#src/modules/catalog/product-option/domain/product-option.model.js';

/**
 * Danh sách size và bảng màu dùng chung (BR-CAT-11). Không có xoá: biến thể
 * tham chiếu bằng FK RESTRICT — muốn bỏ một lựa chọn thì ẩn (`isHidden`).
 * Mã trùng → 409 (adapter đổi P2002 trên `code`, không cần pre-check riêng). Không tồn tại
 * → 404 do AllExceptionsFilter map P2025. Cũng là service công khai của feature cho product
 * (`findSize`, `findColor`).
 */
@Injectable()
export class ProductOptionService {
  constructor(private readonly options: ProductOptionRepository) {}

  listSizes(includeHidden: boolean): Promise<Size[]> {
    return this.options.listSizes(includeHidden);
  }

  findSize(id: string): Promise<Size | null> {
    return this.options.findSize(id);
  }

  createSize(input: NewSize): Promise<Size> {
    return this.options.createSize(input);
  }

  updateSize(id: string, changes: SizeChanges): Promise<Size> {
    return this.options.updateSize(id, changes);
  }

  listColors(includeHidden: boolean): Promise<Color[]> {
    return this.options.listColors(includeHidden);
  }

  findColor(id: string): Promise<Color | null> {
    return this.options.findColor(id);
  }

  createColor(input: NewColor): Promise<Color> {
    return this.options.createColor({ ...input, hex: input.hex.toUpperCase() });
  }

  updateColor(id: string, changes: ColorChanges): Promise<Color> {
    return this.options.updateColor(id, { ...changes, ...(changes.hex && { hex: changes.hex.toUpperCase() }) });
  }
}
