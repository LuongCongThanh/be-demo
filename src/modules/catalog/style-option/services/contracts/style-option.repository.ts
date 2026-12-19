import type {
  NewStyleOption,
  StyleOption,
  StyleOptionChanges,
  StyleOptionKind,
} from '#src/modules/catalog/style-option/models/style-option.model.js';

/** Bảng `style_options`. Mọi thao tác theo `kind`, nên một Kiểu ve không bao giờ đọc hay sửa được qua route Kiểu cổ. */
export abstract class StyleOptionRepository {
  abstract list(kind: StyleOptionKind, includeHidden: boolean): Promise<StyleOption[]>;
  abstract find(kind: StyleOptionKind, id: string): Promise<StyleOption | null>;
  abstract create(kind: StyleOptionKind, input: NewStyleOption): Promise<StyleOption>;
  abstract update(id: string, changes: StyleOptionChanges): Promise<StyleOption>;
  abstract updateImage(id: string, storageKey: string | null): Promise<StyleOption>;
  abstract delete(id: string): Promise<void>;
}
