import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { paginate, Paginated } from '#src/common/pagination/paginate.js';
import { toSlug } from '#src/common/utils/slug.util.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CategoryService } from '#src/modules/catalog/category/services/category.service.js';
import {
  ProductRepository,
  type AdminProductFilter,
  type NewProduct,
  type ProductChanges,
} from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { assertGarmentGender } from '#src/modules/catalog/product/models/product-garment.rules.js';
import { assertEnoughImagesToPublish, assertOfferingSelected } from '#src/modules/catalog/product/models/product-offering.rules.js';
import type { Product, ProductStatus } from '#src/modules/catalog/product/models/product.model.js';
import { toOfferingColumns, type OfferingColumns, type OfferingsInput } from '#src/modules/catalog/product/models/product-offering-input.js';
import { ReadyToWearStatsService } from '#src/modules/catalog/product/services/ready-to-wear-stats.service.js';
import type { AdminProductDetail } from '#src/modules/catalog/product/models/product-detail.js';
import { AdminSuitService } from '#src/modules/catalog/product/services/admin-suit.service.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';

/** Body tạo: các cột Phương thức bán đi qua `readyToWear` / `bespoke`. */
export type CreateProductInput = Omit<NewProduct, 'slug' | keyof OfferingColumns> & OfferingsInput;
export type UpdateProductInput = Omit<ProductChanges, 'slug' | 'publishedAt' | keyof OfferingColumns> & OfferingsInput;

/**
 * Back-office catalog (STAFF đọc, ADMIN ghi). Không có xoá cứng: "xoá" là
 * archive (BR-CAT-09) — dữ liệu đơn hàng sau này luôn tham chiếu được.
 *
 * Chuyển trạng thái sản phẩm: DRAFT → ACTIVE, ACTIVE ↔ ARCHIVED,
 * DRAFT → ARCHIVED. Không quay về DRAFT. `publishedAt` set ở lần đầu ACTIVE.
 * Biến thể: `AdminProductVariantService`.
 */
@Injectable()
export class AdminProductService {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryService,
    private readonly transactionRunner: TransactionRunner,
    private readonly readyToWearStats: ReadyToWearStatsService,
    private readonly suits: AdminSuitService,
    private readonly publishState: ProductPublishStateService,
  ) {}

  /** Gán Sản phẩm chỉ vào Danh mục lá, dưới khoá cây Danh mục (ADR 0033). */
  async create({ readyToWear, bespoke, ...dto }: CreateProductInput): Promise<Product> {
    assertGarmentGender({ garmentType: dto.garmentType ?? null, gender: dto.gender });
    // Mặc định của cột: Hàng có sẵn bật, May đo tắt. Nháp cũng phải giữ ít nhất một Phương thức bán (Q3).
    assertOfferingSelected({ readyToWearEnabled: readyToWear?.enabled ?? true, bespokeEnabled: bespoke?.enabled ?? false });
    // Hàng có sẵn bật mặc định (DEFAULT của cột) để client chưa gửi Phương thức bán vẫn tạo được như trước.
    return this.transactionRunner.run(async () => {
      await this.categories.lockLeafForAssignment(dto.categoryId);
      const slug = await this.uniqueSlug(dto.name);
      return this.products.create({ ...dto, ...toOfferingColumns({ readyToWear, bespoke }), slug });
    });
  }

  findAll({ page, limit, ...filter }: AdminProductFilter & { page: number; limit: number }): Promise<Paginated<Product>> {
    return paginate(
      page,
      limit,
      ({ skip, take }) => this.products.findPage(filter, skip, take),
      () => this.products.count(filter),
    );
  }

  async findOne(id: string): Promise<AdminProductDetail> {
    const product = await this.products.findWithDetails(id);
    if (!product) {
      throw new NotFoundError(`Product #${id} not found`);
    }
    const stats = product.readyToWearEnabled ? await this.readyToWearStats.of(product.variants, (variant) => Number(variant.price)) : undefined;
    return { ...product, stats };
  }

  /** Chỉ kiểm Danh mục lá khi body có `categoryId` (dữ liệu cũ do script rà soát dọn). */
  async update(id: string, dto: UpdateProductInput): Promise<Product> {
    const { categoryId } = dto;
    return this.transactionRunner.run(async () => {
      // Khoá dòng Sản phẩm: các thao tác đổi điều kiện đăng bán nối đuôi nhau, kiểm trên đúng dữ liệu sẽ ghi (BR-CAT-20.5).
      const current = await this.findProductOrThrow(id, { lockForUpdate: true });
      if (categoryId !== undefined) await this.categories.lockLeafForAssignment(categoryId);
      return this.applyUpdate(current, dto);
    });
  }

  private async applyUpdate(current: Product, dto: UpdateProductInput): Promise<Product> {
    const { id } = current;
    const { status, readyToWear, bespoke, ...fields } = dto;
    const changes: ProductChanges = { ...fields, ...toOfferingColumns({ readyToWear, bespoke }), ...this.statusChange(current, status) };
    const garmentType = dto.garmentType === undefined ? current.garmentType : dto.garmentType;
    const gender = dto.gender ?? current.gender;
    assertGarmentGender({ garmentType, gender });
    await this.suits.assertGarmentChangeAllowed(current, { garmentType, gender });
    const next: Product = {
      ...current,
      status: changes.status ?? current.status,
      readyToWearEnabled: changes.readyToWearEnabled ?? current.readyToWearEnabled,
      bespokeEnabled: changes.bespokeEnabled ?? current.bespokeEnabled,
      bespokePriceFrom: changes.bespokePriceFrom === undefined ? current.bespokePriceFrom : changes.bespokePriceFrom,
      weightGrams: dto.weightGrams === undefined ? current.weightGrams : dto.weightGrams,
      garmentType,
      fit: dto.fit === undefined ? current.fit : dto.fit,
    };
    assertOfferingSelected(next);
    if (await this.mustCheckPublishState(current, dto, Boolean(changes.status))) await this.assertPublishState(next, current.status);
    if (dto.name) {
      changes.slug = await this.uniqueSlug(dto.name, id);
    }
    const updated = await this.products.update(id, changes);
    // BR-CAT-20.5: món của Bộ vest `ACTIVE` không được làm Bộ vest mất Phương thức bán hợp lệ cuối (Q9).
    if (changes.status || touchesPublishConditions(dto)) await this.suits.assertSuitsStillPublishable(id);
    return updated;
  }

  /**
   * Đổi trạng thái: kiểm đầy đủ. Giữ `ACTIVE`: BR-CAT-20.5 chỉ từ chối thao tác làm Sản phẩm mất điều kiện, nên Sản phẩm
   * `active` cũ đã thiếu điều kiện vẫn sửa được (Q7) và chỉ bị kiểm khi đổi trạng thái.
   */
  private async mustCheckPublishState(current: Product, dto: UpdateProductInput, statusChanged: boolean): Promise<boolean> {
    if (statusChanged) return true;
    if (current.status !== 'ACTIVE' || !touchesPublishConditions(dto)) return false;
    return this.publishState.isPublishable(current);
  }

  /** Idempotent: đã ARCHIVED thì trả nguyên trạng. */
  archive(id: string): Promise<Product> {
    return this.transition(id, 'ARCHIVED');
  }

  /** ARCHIVED → ACTIVE; đã ACTIVE thì trả nguyên trạng. DRAFT → 400 (phải publish). */
  async unarchive(id: string): Promise<Product> {
    const current = await this.findProductOrThrow(id);
    if (current.status === 'DRAFT') {
      throw new InvalidInputError('A DRAFT product is not archived — publish it by setting status ACTIVE');
    }
    return this.transition(id, 'ACTIVE');
  }

  /** Kiểm BR-CAT-20/22/29 trên đúng lần đọc dùng để ghi, để không sang ACTIVE theo dữ liệu cũ. */
  private transition(id: string, status: ProductStatus): Promise<Product> {
    return this.transactionRunner.run(() => this.transitionLocked(id, status));
  }

  private async transitionLocked(id: string, status: ProductStatus): Promise<Product> {
    const current = await this.findProductOrThrow(id, { lockForUpdate: true });
    if (current.status === status) return current;
    const changes = this.statusChange(current, status);
    await this.assertPublishState({ ...current, status }, current.status);
    const updated = await this.products.update(id, changes);
    await this.suits.assertSuitsStillPublishable(id);
    return updated;
  }

  /**
   * BR-CAT-20.4/29: Sản phẩm sang hoặc giữ `ACTIVE` cần một Phương thức bán hợp lệ; sang `ACTIVE` từ trạng thái khác
   * cần thêm đủ ảnh. Đếm Biến thể và ảnh trong cùng giao dịch với lần ghi, dưới khoá dòng Sản phẩm.
   */
  private async assertPublishState(next: Product, previous: ProductStatus): Promise<void> {
    if (next.status !== 'ACTIVE') return;
    await this.publishState.assertPublishable(next);
    if (previous !== 'ACTIVE') assertEnoughImagesToPublish(await this.products.countImages(next.id));
  }

  private statusChange(current: Product, next: ProductStatus | undefined): ProductChanges {
    if (!next || next === current.status) return {};
    if (next === 'DRAFT') {
      throw new InvalidInputError(`Cannot move a ${current.status} product back to DRAFT`);
    }
    return {
      status: next,
      ...(next === 'ACTIVE' && !current.publishedAt && { publishedAt: new Date() }),
    };
  }

  private async findProductOrThrow(id: string, options?: { lockForUpdate?: boolean }): Promise<Product> {
    const product = await this.products.findById(id, options);
    if (!product) {
      throw new NotFoundError(`Product #${id} not found`);
    }
    return product;
  }

  /** Pre-check trùng tên cho message rõ ràng; unique constraint vẫn là chốt chặn thật. */
  private async uniqueSlug(name: string, selfId?: string): Promise<string> {
    const slug = toSlug(name);
    // Cùng message với `toSlugOrThrow` (common ném BadRequestException, application chỉ ném lỗi nghiệp vụ).
    if (!slug) throw new InvalidInputError(`Product name "${name}" does not produce a valid slug`);
    const existing = await this.products.findIdBySlug(slug);
    if (existing && existing !== selfId) {
      throw new ConflictError(`Product name "${name}" already exists`);
    }
    return slug;
  }
}

/** Trường của body làm đổi điều kiện đăng bán của Sản phẩm `active` (BR-CAT-20.5). */
function touchesPublishConditions(dto: UpdateProductInput): boolean {
  return (
    dto.readyToWear?.enabled !== undefined ||
    dto.bespoke?.enabled !== undefined ||
    dto.bespoke?.priceFrom !== undefined ||
    dto.weightGrams !== undefined ||
    dto.fit !== undefined ||
    dto.garmentType !== undefined
  );
}
