import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { paginate, Paginated } from '#src/common/pagination/paginate.js';
import { toSlug } from '#src/common/utils/slug.util.js';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CATEGORY_AUDIT_ENTITY, CATEGORY_AUDIT_FIELDS } from '#src/modules/catalog/category/models/category-audit.js';
import { CategoryLanguageRepository } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';
import {
  CategoryRepository,
  type CategoryContentUpdate,
  type CategoryTranslationContentChange,
} from '#src/modules/catalog/category/services/contracts/category.repository.js';
import { CategorySlugConflictError } from '#src/modules/catalog/category/models/category-errors.js';
import type { CategoryWithTranslations } from '#src/modules/catalog/category/models/category.model.js';

export interface CreateCategoryInput {
  name: string;
  nameEn?: string | null;
  description?: string;
  parentId?: string | null;
  sortOrder?: number;
  isVisible?: boolean;
}

export interface UpdateCategoryInput {
  name?: string;
  nameEn?: string | null;
  description?: string;
  parentId?: string | null;
  sortOrder?: number;
  isVisible?: boolean;
}

/**
 * Back-office danh mục (STAFF đọc, ADMIN ghi). Cây nhiều cấp với hai bất biến
 * (ADR 0001): không có vòng lặp, và không xoá được danh mục còn con hoặc còn
 * sản phẩm. Service kiểm tra trước để trả lỗi rõ ràng; FK RESTRICT ở DB là
 * lưới an toàn.
 */
@Injectable()
export class AdminCategoryService {
  constructor(
    private readonly repository: CategoryRepository,
    private readonly languages: CategoryLanguageRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

  async create(dto: CreateCategoryInput, actorUserId: string): Promise<CategoryWithTranslations> {
    const { nameEn, ...input } = dto;
    try {
      return await this.transactionRunner.run(async () => {
        // Khoá cây trước khoá ngôn ngữ (ADR 0033): gán Sản phẩm không chen giữa kiểm tra và ghi con.
        if (dto.parentId) {
          await this.repository.acquireCategoryTreeWriteLock();
          await this.assertExists(dto.parentId, 'Parent category');
          await this.assertHoldsNoProducts(dto.parentId);
        }
        const slug = await this.uniqueSlug(dto.name);
        await this.languages.acquireCategoryLanguageWriteLock();
        const enabledLocales = await this.languages.findEnabledCategoryLanguages();
        const locales = new Map<string, number>([['en', 0]]);
        for (const language of enabledLocales) {
          if (language.locale !== 'vi') locales.set(language.locale, language.generation);
        }
        const translations = [...locales].map(([locale, enableGeneration]) => ({
          locale,
          name: locale === 'en' ? (nameEn ?? null) : null,
          status: locale === 'en' && nameEn ? ('MANUAL' as const) : ('PENDING' as const),
          enableGeneration,
        }));
        const created = await this.repository.createCategory({ ...input, slug, translations });
        await this.recordAudit(actorUserId, 'category.create', created.id, { after: auditSnapshot(created, CATEGORY_AUDIT_FIELDS) });
        return created;
      });
    } catch (error) {
      if (error instanceof CategorySlugConflictError) {
        throw new ConflictError(`Category name "${dto.name}" already exists`);
      }
      throw error;
    }
  }

  findAll({ page, limit }: { page: number; limit: number }): Promise<Paginated<CategoryWithTranslations>> {
    return paginate(
      page,
      limit,
      ({ skip, take }) => this.repository.findCategoryPage(skip, take),
      () => this.repository.countCategories(),
    );
  }

  async findOne(id: string): Promise<CategoryWithTranslations> {
    const category = await this.repository.findCategoryWithTranslations(id);
    if (!category) {
      throw new NotFoundError(`Category #${id} not found`);
    }
    return category;
  }

  async update(id: string, dto: UpdateCategoryInput, actorUserId: string): Promise<CategoryWithTranslations> {
    return this.transactionRunner.run(async () => {
      // Serialize tree moves across instances. Opposing concurrent moves must not both pass the cycle check.
      if (dto.parentId !== undefined) await this.repository.acquireCategoryTreeWriteLock();
      const current = await this.findOne(id);
      const updated = await this.updateContent(current, dto);
      await this.recordAudit(actorUserId, 'category.update', id, auditChanges(current, updated, CATEGORY_AUDIT_FIELDS));
      return updated;
    });
  }

  /** `current`: trạng thái biên tập và revision đọc trước khi kiểm tra di chuyển cây. */
  private async updateContent(current: CategoryWithTranslations, dto: UpdateCategoryInput): Promise<CategoryWithTranslations> {
    const { id } = current;
    if (dto.parentId) await this.assertNoCycle(id, dto.parentId);
    if (dto.parentId && dto.parentId !== current.parentId) await this.assertHoldsNoProducts(dto.parentId);

    const { nameEn, ...input } = dto;
    const english = current.translations.find((translation) => translation.locale === 'en')!;
    const renamed = dto.name !== undefined && dto.name !== current.name;
    const updates: CategoryTranslationContentChange[] = [];
    if (nameEn !== undefined || renamed) {
      const nextSourceVersion = current.sourceVersion + (renamed ? 1 : 0);
      updates.push(
        ...current.translations.flatMap((translation): CategoryTranslationContentChange[] => {
          const base = { locale: translation.locale, expectedRevision: translation.revision, sourceVersion: nextSourceVersion };
          if (translation.locale === 'en' && nameEn !== undefined) {
            return [{ ...base, name: nameEn, status: nameEn === null ? 'PENDING' : 'MANUAL' }];
          }
          if (!renamed) return [];
          if (translation.status === 'MANUAL' || translation.status === 'REVIEW') return [{ ...base, status: 'REVIEW' }];
          return [{ ...base, name: null, status: 'PENDING' }];
        }),
      );
    }
    // The nested write is atomic. Both source and translation revisions revoke stale edits/results.
    const update: CategoryContentUpdate = {
      id,
      expectedSourceVersion: current.sourceVersion,
      expectedEnglishRevision: english.revision,
      fields: input,
      incrementSourceVersion: renamed,
      translations: updates,
    };
    const updated = await this.repository.updateCategoryContent(update);
    if (updated) return updated;
    await this.findOne(id);
    throw new ConflictError('Category content changed concurrently — reload and retry');
  }

  async remove(id: string, actorUserId: string): Promise<void> {
    await this.transactionRunner.run(async () => {
      // Đọc trước để có `before` cho audit (ticket 89); không có thì 404.
      const current = await this.findOne(id);
      await this.assertRemovable(id);
      // TOCTOU: request khác có thể gắn con/sản phẩm ngay sau pre-check — chỉ FK
      // RESTRICT (P2003) chặn được thật; dịch sang cùng lỗi 409.
      const result = await this.repository.deleteCategory(id);
      if (result === 'restricted') {
        throw new ConflictError('Category still has subcategories or products — move them before deleting');
      }
      await this.recordAudit(actorUserId, 'category.delete', id, { before: auditSnapshot(current, CATEGORY_AUDIT_FIELDS) });
    });
  }

  /** Một dòng `audit_logs` cho Danh mục, trong giao dịch đang mở (ADR 0005, ticket 89). */
  private recordAudit(actorUserId: string, action: string, entityId: string, changes: Pick<AuditEntry, 'before' | 'after'>): Promise<void> {
    return this.audit.record({ actorUserId, action, entityType: CATEGORY_AUDIT_ENTITY, entityId, ...changes });
  }

  private async assertRemovable(id: string): Promise<void> {
    const [childCount, productCount] = await Promise.all([
      this.repository.countChildCategories(id),
      // Mọi trạng thái, kể cả ARCHIVED: sản phẩm không bao giờ mất danh mục.
      this.repository.countProductsInCategory(id),
    ]);
    if (childCount > 0) {
      throw new ConflictError(`Category still has ${childCount} subcategory(ies) — move or delete them first`);
    }
    if (productCount > 0) {
      throw new ConflictError(`Category still has ${productCount} product(s) — reassign them before deleting`);
    }
  }

  /**
   * Đi ngược chuỗi tổ tiên của parent mới: gặp chính danh mục đang sửa nghĩa
   * là nó sẽ thành tổ tiên của chính mình → 400. Parent không tồn tại → 404.
   */
  private async assertNoCycle(id: string, newParentId: string): Promise<void> {
    if (newParentId === id) {
      throw new InvalidInputError('A category cannot be its own parent');
    }
    await this.assertExists(newParentId, 'Parent category');

    const seen = new Set<string>();
    let cursor: string | null = newParentId;
    while (cursor) {
      if (cursor === id) {
        throw new InvalidInputError('Moving the category under its own descendant would create a cycle');
      }
      if (seen.has(cursor)) throw new InvalidInputError('The destination category tree contains a cycle');
      seen.add(cursor);
      cursor = await this.repository.findCategoryParentId(cursor);
    }
  }

  /** Sản phẩm chỉ gán vào Danh mục lá (BR-CAT-32): cha đích đang có Sản phẩm (mọi trạng thái) → 409, không tự chuyển. */
  private async assertHoldsNoProducts(parentId: string): Promise<void> {
    const productCount = await this.repository.countProductsInCategory(parentId);
    if (productCount > 0) {
      throw new ConflictError(`Category has ${productCount} product(s) — reassign them before adding subcategories`);
    }
  }

  private async assertExists(id: string, label: string): Promise<void> {
    const found = await this.repository.findCategoryId(id);
    if (!found) {
      throw new NotFoundError(`${label} #${id} not found`);
    }
  }

  /** Pre-check trùng tên cho message rõ ràng; unique constraint vẫn là chốt chặn thật. */
  private async uniqueSlug(name: string): Promise<string> {
    const slug = toSlug(name);
    // Cùng message với `toSlugOrThrow` (common ném BadRequestException, application chỉ ném lỗi nghiệp vụ).
    if (!slug) throw new InvalidInputError(`Category name "${name}" does not produce a valid slug`);
    // Trùng tên (=> trùng slug) bị từ chối thẳng — không tự thêm hậu tố số.
    const existing = await this.repository.findCategoryIdBySlug(slug);
    if (existing) {
      throw new ConflictError(`Category name "${name}" already exists`);
    }
    return slug;
  }
}
