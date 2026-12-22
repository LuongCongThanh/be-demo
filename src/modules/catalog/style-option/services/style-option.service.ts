import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { StyleOptionRepository } from '#src/modules/catalog/style-option/services/contracts/style-option.repository.js';
import type {
  NewStyleOption,
  StyleOption,
  StyleOptionChanges,
  StyleOptionKind,
} from '#src/modules/catalog/style-option/models/style-option.model.js';

import { STYLE_OPTION_AUDIT_ENTITY, STYLE_OPTION_AUDIT_FIELDS } from '#src/modules/catalog/style-option/models/style-option-audit.js';

const LABEL: Record<StyleOptionKind, string> = { LAPEL: 'Lapel style', COLLAR: 'Collar style' };

/**
 * Kiểu ve và Kiểu cổ của May đo (BR-CAT-25.3, 25.4). Chưa nơi nào tham chiếu (Yêu cầu tư vấn đến sau), nên xoá được (Q4);
 * mục ẩn không hiện trên web. Cũng là service công khai cho product (`listVisible`).
 */
@Injectable()
export class StyleOptionService {
  constructor(
    private readonly styles: StyleOptionRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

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

  create(kind: StyleOptionKind, input: NewStyleOption, actorUserId: string): Promise<StyleOption> {
    return this.transactionRunner.run(async () => {
      const created = await this.styles.create(kind, input);
      await this.recordAudit(actorUserId, 'style-option.create', created.id, { after: auditSnapshot(created, STYLE_OPTION_AUDIT_FIELDS) });
      return created;
    });
  }

  update(kind: StyleOptionKind, id: string, changes: StyleOptionChanges, actorUserId: string): Promise<StyleOption> {
    return this.transactionRunner.run(async () => {
      const current = await this.findOrFail(kind, id);
      const updated = await this.styles.update(id, changes);
      await this.recordAudit(actorUserId, 'style-option.update', id, auditChanges(current, updated, STYLE_OPTION_AUDIT_FIELDS));
      return updated;
    });
  }

  remove(kind: StyleOptionKind, id: string, actorUserId: string): Promise<void> {
    return this.transactionRunner.run(async () => {
      const current = await this.findOrFail(kind, id);
      await this.styles.delete(id);
      await this.recordAudit(actorUserId, 'style-option.delete', id, { before: auditSnapshot(current, STYLE_OPTION_AUDIT_FIELDS) });
    });
  }

  /** Một dòng `audit_logs` cho Kiểu ve/Kiểu cổ, trong giao dịch đang mở; ảnh (StyleOptionImageService) cũng ghi qua đây. */
  recordAudit(actorUserId: string, action: string, entityId: string, changes: Pick<AuditEntry, 'before' | 'after'>): Promise<void> {
    return this.audit.record({ actorUserId, action, entityType: STYLE_OPTION_AUDIT_ENTITY, entityId, ...changes });
  }
}
