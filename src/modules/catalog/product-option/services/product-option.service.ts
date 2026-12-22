import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { ProductOptionRepository } from '#src/modules/catalog/product-option/services/contracts/product-option.repository.js';
import type { Color, ColorChanges, NewColor, NewSize, Size, SizeChanges } from '#src/modules/catalog/product-option/models/product-option.model.js';

const SIZE_AUDIT_FIELDS = ['code', 'name', 'sortOrder', 'isHidden'] as const;
const COLOR_AUDIT_FIELDS = ['code', 'name', 'hex', 'isHidden'] as const;

/**
 * Danh sách size và bảng màu dùng chung (BR-CAT-11). Không có xoá: biến thể
 * tham chiếu bằng FK RESTRICT — muốn bỏ một lựa chọn thì ẩn (`isHidden`).
 * Mã trùng → 409 (adapter đổi P2002 trên `code`, không cần pre-check riêng). Không tồn tại → 404.
 * Mỗi lần ghi có một dòng audit trong cùng giao dịch (ticket 89). Cũng là service công khai của
 * feature cho product (`findSize`, `findColor`).
 */
@Injectable()
export class ProductOptionService {
  constructor(
    private readonly options: ProductOptionRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

  listSizes(includeHidden: boolean): Promise<Size[]> {
    return this.options.listSizes(includeHidden);
  }

  findSize(id: string): Promise<Size | null> {
    return this.options.findSize(id);
  }

  createSize(input: NewSize, actorUserId: string): Promise<Size> {
    return this.transactionRunner.run(async () => {
      const size = await this.options.createSize(input);
      await this.audit.record({
        actorUserId,
        action: 'size.create',
        entityType: 'size',
        entityId: size.id,
        after: auditSnapshot(size, SIZE_AUDIT_FIELDS),
      });
      return size;
    });
  }

  updateSize(id: string, changes: SizeChanges, actorUserId: string): Promise<Size> {
    return this.transactionRunner.run(async () => {
      const current = await this.options.findSize(id);
      if (!current) throw new NotFoundError(`Size #${id} not found`);
      const size = await this.options.updateSize(id, changes);
      await this.audit.record({
        actorUserId,
        action: 'size.update',
        entityType: 'size',
        entityId: id,
        ...auditChanges(current, size, SIZE_AUDIT_FIELDS),
      });
      return size;
    });
  }

  listColors(includeHidden: boolean): Promise<Color[]> {
    return this.options.listColors(includeHidden);
  }

  findColor(id: string): Promise<Color | null> {
    return this.options.findColor(id);
  }

  createColor(input: NewColor, actorUserId: string): Promise<Color> {
    return this.transactionRunner.run(async () => {
      const color = await this.options.createColor({ ...input, hex: input.hex.toUpperCase() });
      await this.audit.record({
        actorUserId,
        action: 'color.create',
        entityType: 'color',
        entityId: color.id,
        after: auditSnapshot(color, COLOR_AUDIT_FIELDS),
      });
      return color;
    });
  }

  updateColor(id: string, changes: ColorChanges, actorUserId: string): Promise<Color> {
    return this.transactionRunner.run(async () => {
      const current = await this.options.findColor(id);
      if (!current) throw new NotFoundError(`Color #${id} not found`);
      const color = await this.options.updateColor(id, { ...changes, ...(changes.hex && { hex: changes.hex.toUpperCase() }) });
      await this.audit.record({
        actorUserId,
        action: 'color.update',
        entityType: 'color',
        entityId: id,
        ...auditChanges(current, color, COLOR_AUDIT_FIELDS),
      });
      return color;
    });
  }
}
