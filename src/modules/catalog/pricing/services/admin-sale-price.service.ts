import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { SalePriceRepository } from '#src/modules/catalog/pricing/services/contracts/sale-price.repository.js';
import { priceAfterPercentOff, salePriceStatus } from '#src/modules/catalog/pricing/models/sale-price-status.js';
import { OVERLAP_MESSAGE, toSalePriceView, type SalePrice, type SalePriceView } from '#src/modules/catalog/pricing/models/sale-price.model.js';

export interface CreateSalePriceInput {
  variantIds: string[];
  price?: number;
  percentOff?: number;
  startsAt?: Date;
  endsAt: Date;
}

export interface UpdateSalePriceInput {
  price?: number;
  startsAt?: Date;
  endsAt?: Date;
}

/** `audit_logs.entity_type` của Giá khuyến mãi; mỗi Giá khuyến mãi tạo ra là một dòng (ticket 89, Q8). */
const SALE_PRICE_AUDIT_ENTITY = 'sale-price';
const SALE_PRICE_AUDIT_FIELDS = ['variantId', 'price', 'startsAt', 'endsAt'] as const satisfies readonly (keyof SalePrice)[];

/** A start this far in the past is treated as "now" (form submit and clock skew), not rejected. */
const START_GRACE_MS = 5 * 60_000;

/**
 * Giá khuyến mãi (US-804, BR-PRC-01/02/05). Trạng thái tính theo thời điểm request:
 * sắp diễn ra thì sửa/xoá tự do; đang hiệu lực chỉ đổi thời gian kết thúc hoặc kết thúc ngay;
 * đã kết thúc chỉ xem.
 */
@Injectable()
export class AdminSalePriceService {
  constructor(
    private readonly salePrices: SalePriceRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
  ) {}

  async listForProduct(productId: string): Promise<SalePriceView[]> {
    await this.assertProduct(productId);
    const rows = await this.salePrices.listForProduct(productId);
    const now = this.clock.now();
    return rows.map((row) => toSalePriceView(row, now));
  }

  async create(productId: string, dto: CreateSalePriceInput, createdById: string): Promise<SalePriceView[]> {
    if ((dto.price === undefined) === (dto.percentOff === undefined)) {
      throw new InvalidInputError('Send exactly one of price or percentOff');
    }
    await this.assertProduct(productId);
    const now = this.clock.now();
    const startsAt = this.validStart(dto.startsAt ?? now, now);
    this.assertPeriod(startsAt, dto.endsAt);

    const ids = dto.variantIds;
    // Khoá các Biến thể: Giá bán không đổi giữa lúc kiểm và lúc ghi (BR-PRC-01, BR-PRC-05).
    // Trùng khoảng ở DB (exclusion constraint): adapter ném ConflictError(OVERLAP_MESSAGE).
    const created = await this.transactionRunner.run(async () => {
      await this.salePrices.lockVariants(ids);
      const variants = await this.salePrices.findVariantsOfProduct(productId, ids);
      if (variants.length !== ids.length) {
        throw new NotFoundError('One or more variants do not belong to this product');
      }
      const archived = variants.filter((v) => v.status !== 'ACTIVE').map((v) => v.sku);
      if (archived.length > 0) throw new InvalidInputError(`Archived variants cannot go on sale: ${archived.join(', ')}`);

      const planned = variants.map((variant) => {
        const price = dto.price === undefined ? priceAfterPercentOff(variant.price, dto.percentOff ?? 0) : BigInt(dto.price);
        if (price <= 0n || price >= variant.price) {
          throw new InvalidInputError(`Sale price for ${variant.sku} must be above 0 and below its price ${Number(variant.price)}`);
        }
        return { variantId: variant.id, price };
      });

      const overlapping = await this.salePrices.findOverlappingSkus(ids, startsAt, dto.endsAt);
      if (overlapping.length > 0) {
        throw new ConflictError(`${OVERLAP_MESSAGE}: ${[...new Set(overlapping)].join(', ')}`);
      }

      const rows = await Promise.all(
        planned.map(({ variantId, price }) => this.salePrices.create({ variantId, price, startsAt, endsAt: dto.endsAt, createdById })),
      );
      for (const row of rows) {
        await this.recordAudit(createdById, 'sale-price.create', row.id, { after: auditSnapshot(row, SALE_PRICE_AUDIT_FIELDS) });
      }
      return rows;
    });
    return created.map((row) => toSalePriceView(row, now));
  }

  async update(id: string, dto: UpdateSalePriceInput, actorUserId: string): Promise<SalePriceView> {
    const current = await this.findOrThrow(id);
    const now = this.clock.now();
    const status = salePriceStatus(current, now);
    if (status === 'ENDED') throw new ConflictError('An ended sale price cannot change');
    if (status === 'ACTIVE' && (dto.price !== undefined || dto.startsAt !== undefined)) {
      throw new ConflictError('Only the end of an active sale price can change');
    }

    const startsAt = dto.startsAt === undefined ? current.startsAt : this.validStart(dto.startsAt, now);
    const endsAt = dto.endsAt ?? current.endsAt;
    this.assertPeriod(startsAt, endsAt);
    if (endsAt <= now) throw new InvalidInputError('endsAt must be in the future; use the end action to stop it now');

    const updated = await this.transactionRunner.run(async () => {
      await this.salePrices.lockVariants([current.variantId]);
      const variantPrice = await this.salePrices.findVariantPrice(current.variantId);
      // Kiểm lại cả khi chỉ đổi thời gian: Giá bán có thể đã đổi từ lúc tạo.
      const price = dto.price === undefined ? current.price : BigInt(dto.price);
      if (price >= variantPrice) {
        throw new InvalidInputError(`Sale price must be below the variant price ${Number(variantPrice)}`);
      }
      const saved = await this.salePrices.update(id, { price, startsAt, endsAt });
      await this.recordAudit(actorUserId, 'sale-price.update', id, auditChanges(current, saved, SALE_PRICE_AUDIT_FIELDS));
      return saved;
    });
    return toSalePriceView(updated, now);
  }

  /** Kết thúc ngay một Giá khuyến mãi đang hiệu lực. */
  async end(id: string, actorUserId: string): Promise<SalePriceView> {
    const current = await this.findOrThrow(id);
    const now = this.clock.now();
    if (salePriceStatus(current, now) !== 'ACTIVE') throw new ConflictError('Only an active sale price can be ended');
    const updated = await this.transactionRunner.run(async () => {
      await this.salePrices.lockVariants([current.variantId]);
      const fresh = await this.salePrices.findById(id);
      if (!fresh) throw new NotFoundError(`Sale price #${id} not found`);
      if (salePriceStatus(fresh, now) !== 'ACTIVE') throw new ConflictError('Only an active sale price can be ended');
      const ended = await this.salePrices.update(id, { endsAt: now });
      await this.recordAudit(actorUserId, 'sale-price.end', id, auditChanges(fresh, ended, ['endsAt']));
      return ended;
    });
    return toSalePriceView(updated, now);
  }

  /** Chỉ xoá được Giá khuyến mãi chưa bắt đầu; cái đã bắt đầu là lịch sử. */
  async remove(id: string, actorUserId: string): Promise<void> {
    const current = await this.findOrThrow(id);
    if (salePriceStatus(current, this.clock.now()) !== 'UPCOMING') {
      throw new ConflictError('Only an upcoming sale price can be deleted');
    }
    await this.transactionRunner.run(async () => {
      await this.salePrices.delete(id);
      await this.recordAudit(actorUserId, 'sale-price.delete', id, { before: auditSnapshot(current, SALE_PRICE_AUDIT_FIELDS) });
    });
  }

  /** Một dòng `audit_logs` cho một Giá khuyến mãi, trong giao dịch đang mở. */
  private recordAudit(actorUserId: string, action: string, entityId: string, changes: Pick<AuditEntry, 'before' | 'after'>): Promise<void> {
    return this.audit.record({ actorUserId, action, entityType: SALE_PRICE_AUDIT_ENTITY, entityId, ...changes });
  }

  private async findOrThrow(id: string): Promise<SalePrice> {
    const found = await this.salePrices.findById(id);
    if (!found) throw new NotFoundError(`Sale price #${id} not found`);
    return found;
  }

  private async assertProduct(productId: string): Promise<void> {
    if (!(await this.salePrices.productExists(productId))) throw new NotFoundError(`Product #${productId} not found`);
  }

  private validStart(startsAt: Date, now: Date): Date {
    if (startsAt.getTime() < now.getTime() - START_GRACE_MS) throw new InvalidInputError('startsAt cannot be in the past');
    return startsAt < now ? now : startsAt;
  }

  private assertPeriod(startsAt: Date, endsAt: Date): void {
    if (endsAt <= startsAt) throw new InvalidInputError('endsAt must be after startsAt');
  }
}
