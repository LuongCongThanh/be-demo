import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { StyleOptionRepository } from '#src/modules/catalog/style-option/services/contracts/style-option.repository.js';
import type {
  NewStyleOption,
  StyleOption,
  StyleOptionChanges,
  StyleOptionKind,
} from '#src/modules/catalog/style-option/models/style-option.model.js';

const LABEL: Record<StyleOptionKind, string> = { LAPEL: 'Lapel style', COLLAR: 'Collar style' };

/**
 * Kiểu ve và Kiểu cổ của May đo (BR-CAT-25.3, 25.4). Chưa nơi nào tham chiếu (Yêu cầu tư vấn đến sau), nên xoá được (Q4);
 * mục ẩn không hiện trên web. Cũng là service công khai cho product (`listVisible`).
 */
@Injectable()
export class StyleOptionService {
  constructor(private readonly styles: StyleOptionRepository) {}

  list(kind: StyleOptionKind): Promise<StyleOption[]> {
    return this.styles.list(kind, true);
  }

  listVisible(kind: StyleOptionKind): Promise<StyleOption[]> {
    return this.styles.list(kind, false);
  }

  async findOrFail(kind: StyleOptionKind, id: string): Promise<StyleOption> {
    const style = await this.styles.find(kind, id);
    if (!style) throw new NotFoundError(`${LABEL[kind]} #${id} not found`);
    return style;
  }

  create(kind: StyleOptionKind, input: NewStyleOption): Promise<StyleOption> {
    return this.styles.create(kind, input);
  }

  async update(kind: StyleOptionKind, id: string, changes: StyleOptionChanges): Promise<StyleOption> {
    await this.findOrFail(kind, id);
    return this.styles.update(id, changes);
  }

  async remove(kind: StyleOptionKind, id: string): Promise<void> {
    await this.findOrFail(kind, id);
    await this.styles.delete(id);
  }
}
