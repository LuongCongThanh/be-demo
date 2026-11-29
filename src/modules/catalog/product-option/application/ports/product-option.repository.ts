import type {
  Color,
  ColorChanges,
  NewColor,
  NewSize,
  Size,
  SizeChanges,
} from '#src/modules/catalog/product-option/domain/product-option.model.js';

/**
 * Bảng `sizes` và `colors`. Mã trùng ném `ConflictError`; sửa id không tồn tại để lỗi Prisma `P2025`
 * lên `AllExceptionsFilter` (404) như trước.
 */
export abstract class ProductOptionRepository {
  abstract listSizes(includeHidden: boolean): Promise<Size[]>;
  abstract findSize(id: string): Promise<Size | null>;
  abstract createSize(input: NewSize): Promise<Size>;
  abstract updateSize(id: string, changes: SizeChanges): Promise<Size>;
  abstract listColors(includeHidden: boolean): Promise<Color[]>;
  abstract findColor(id: string): Promise<Color | null>;
  abstract createColor(input: NewColor): Promise<Color>;
  abstract updateColor(id: string, changes: ColorChanges): Promise<Color>;
}
