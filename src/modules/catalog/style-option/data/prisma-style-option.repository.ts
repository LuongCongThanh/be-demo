import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { StyleOptionRepository } from '#src/modules/catalog/style-option/services/contracts/style-option.repository.js';
import type {
  NewStyleOption,
  StyleOption,
  StyleOptionChanges,
  StyleOptionKind,
} from '#src/modules/catalog/style-option/models/style-option.model.js';

const FIELDS = { id: true, kind: true, name: true, imageStorageKey: true, isHidden: true } as const;

@Injectable()
export class PrismaStyleOptionRepository extends StyleOptionRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  list(kind: StyleOptionKind, includeHidden: boolean): Promise<StyleOption[]> {
    return this.txHost.tx.styleOption.findMany({
      where: { kind, ...(includeHidden ? {} : { isHidden: false }) },
      select: FIELDS,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  find(kind: StyleOptionKind, id: string): Promise<StyleOption | null> {
    return this.txHost.tx.styleOption.findFirst({ where: { id, kind }, select: FIELDS });
  }

  create(kind: StyleOptionKind, input: NewStyleOption): Promise<StyleOption> {
    return this.txHost.tx.styleOption.create({ data: { ...input, kind }, select: FIELDS });
  }

  update(id: string, changes: StyleOptionChanges): Promise<StyleOption> {
    return this.txHost.tx.styleOption.update({ where: { id }, data: changes, select: FIELDS });
  }

  updateImage(id: string, storageKey: string | null): Promise<StyleOption> {
    return this.txHost.tx.styleOption.update({ where: { id }, data: { imageStorageKey: storageKey }, select: FIELDS });
  }

  async delete(id: string): Promise<void> {
    await this.txHost.tx.styleOption.delete({ where: { id } });
  }
}
