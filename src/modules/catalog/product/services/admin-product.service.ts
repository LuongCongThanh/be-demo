import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { paginate, Paginated } from '#src/common/pagination/paginate.js';
import { toSlug } from '#src/common/utils/slug.util.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { CategoryService } from '#src/modules/catalog/category/services/category.service.js';
import {
  ProductRepository,
  type AdminProductFilter,
  type NewProduct,
  type ProductChanges,
} from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { assertGarmentGender, assertGarmentState } from '#src/modules/catalog/product/models/product-garment.rules.js';
import type { Product, ProductStatus } from '#src/modules/catalog/product/models/product.model.js';
import type { ImageResponseDto } from '#src/modules/catalog/product/api/dto/image-response.dto.js';
import { toImageResponse } from '#src/modules/catalog/product/api/mappers/product-image.mapper.js';
import type { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';

export type ProductDetail = Product & { variants: VariantResponseDto[]; images: ImageResponseDto[] };
export type CreateProductInput = Omit<NewProduct, 'slug'>;
export type UpdateProductInput = Omit<ProductChanges, 'slug' | 'publishedAt'>;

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
    private readonly storage: ImageStorage,
    private readonly categories: CategoryService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /** Gán Sản phẩm chỉ vào Danh mục lá, dưới khoá cây Danh mục (ADR 0033). */
  async create(dto: CreateProductInput): Promise<Product> {
    assertGarmentGender({ garmentType: dto.garmentType ?? null, gender: dto.gender });
    return this.transactionRunner.run(async () => {
      await this.categories.lockLeafForAssignment(dto.categoryId);
      const slug = await this.uniqueSlug(dto.name);
      return this.products.create({ ...dto, slug });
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

  async findOne(id: string): Promise<ProductDetail> {
    const product = await this.products.findWithDetails(id);
    if (!product) {
      throw new NotFoundError(`Product #${id} not found`);
    }
    return {
      ...product,
      variants: product.variants.map(toVariantResponse),
      images: product.images.map((image) => toImageResponse(image, this.storage)),
    };
  }

  /** Chỉ kiểm Danh mục lá khi body có `categoryId` (dữ liệu cũ do script rà soát dọn). */
  async update(id: string, dto: UpdateProductInput): Promise<Product> {
    const { categoryId } = dto;
    if (categoryId === undefined) return this.applyUpdate(await this.findProductOrThrow(id), dto);
    return this.transactionRunner.run(async () => {
      const current = await this.findProductOrThrow(id);
      await this.categories.lockLeafForAssignment(categoryId);
      return this.applyUpdate(current, dto);
    });
  }

  private async applyUpdate(current: Product, dto: UpdateProductInput): Promise<Product> {
    const { id } = current;
    const { status, ...fields } = dto;
    const changes: ProductChanges = { ...fields, ...this.statusChange(current, status) };
    assertGarmentState({
      garmentType: dto.garmentType === undefined ? current.garmentType : dto.garmentType,
      fit: dto.fit === undefined ? current.fit : dto.fit,
      gender: dto.gender ?? current.gender,
      status: changes.status ?? current.status,
    });
    if (dto.name) {
      changes.slug = await this.uniqueSlug(dto.name, id);
    }
    return this.products.update(id, changes);
  }

  /** Idempotent: đã ARCHIVED thì trả nguyên trạng. */
  async archive(id: string): Promise<Product> {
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

  /** Kiểm BR-CAT-22 trên đúng lần đọc dùng để ghi, để không sang ACTIVE theo dữ liệu cũ. */
  private async transition(id: string, status: ProductStatus): Promise<Product> {
    const current = await this.findProductOrThrow(id);
    if (current.status === status) return current;
    if (status === 'ACTIVE') assertGarmentState({ ...current, status });
    return this.products.update(id, this.statusChange(current, status));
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

  private async findProductOrThrow(id: string): Promise<Product> {
    const product = await this.products.findById(id);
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
