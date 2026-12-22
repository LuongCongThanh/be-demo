import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { SizeChartRepository } from '#src/modules/catalog/size-chart/services/contracts/size-chart.repository.js';
import {
  SIZE_CHART_COLUMNS,
  type BodyMeasurement,
  type SizeChart,
  type SizeChartKey,
} from '#src/modules/catalog/size-chart/models/size-chart.model.js';
import { assertChartKey, isChartKey, mmToCm, toRowCells } from '#src/modules/catalog/size-chart/models/size-chart.rules.js';
import { SIZE_CHART_ROW_AUDIT_ENTITY, sizeChartRowAuditId, sizeChartRowValues } from '#src/modules/catalog/size-chart/models/size-chart-audit.js';

/**
 * Bảng số đo (BR-CAT-23, US-806). Admin sửa từng dòng size; size đã ẩn giữ dòng cũ và vẫn sửa được.
 * Người mua đọc bảng theo Loại trang phục và Giới tính của một Sản phẩm đang hiển thị, không có size ẩn.
 */
@Injectable()
export class SizeChartService {
  constructor(
    private readonly charts: SizeChartRepository,
    private readonly options: ProductOptionService,
    private readonly products: ProductService,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

  getChart(garmentType: string, gender: string): Promise<SizeChart> {
    return this.read(assertChartKey(garmentType, gender), true);
  }

  async upsertRow(garmentType: string, gender: string, sizeId: string, values: Record<string, unknown>, actorUserId: string): Promise<SizeChart> {
    const key = assertChartKey(garmentType, gender);
    const cells = toRowCells(key.garmentType, values);
    if (!(await this.options.findSize(sizeId))) {
      throw new NotFoundError(`Size #${sizeId} not found`);
    }
    const columns = SIZE_CHART_COLUMNS[key.garmentType];
    await this.transactionRunner.run(async () => {
      const before = sizeChartRowValues(await this.charts.findCells(key), sizeId);
      await this.charts.replaceRow(key, sizeId, cells);
      const after = sizeChartRowValues(
        cells.map((cell) => ({ ...cell, sizeId })),
        sizeId,
      );
      await this.recordAudit(actorUserId, 'size-chart-row.upsert', sizeChartRowAuditId(key, sizeId), auditChanges(before, after, columns));
    });
    return this.read(key, true);
  }

  async deleteRow(garmentType: string, gender: string, sizeId: string, actorUserId: string): Promise<void> {
    const key = assertChartKey(garmentType, gender);
    await this.transactionRunner.run(async () => {
      const before = sizeChartRowValues(await this.charts.findCells(key), sizeId);
      if (!(await this.charts.deleteRow(key, sizeId))) {
        throw new NotFoundError(`Size #${sizeId} has no row in the ${key.garmentType} ${key.gender} size chart`);
      }
      const snapshot = auditSnapshot(before, SIZE_CHART_COLUMNS[key.garmentType]);
      await this.recordAudit(actorUserId, 'size-chart-row.delete', sizeChartRowAuditId(key, sizeId), { before: snapshot });
    });
  }

  /** Một dòng `audit_logs` cho một dòng size của bảng, trong giao dịch đang mở (ticket 89). */
  private recordAudit(actorUserId: string, action: string, entityId: string, changes: Pick<AuditEntry, 'before' | 'after'>): Promise<void> {
    return this.audit.record({ actorUserId, action, entityType: SIZE_CHART_ROW_AUDIT_ENTITY, entityId, ...changes });
  }

  /** Sản phẩm không có Loại trang phục hoặc là Bộ vest thì không có bảng: 404. */
  async getProductChart(productId: string): Promise<SizeChart> {
    const { garmentType, gender } = await this.products.findOne(productId);
    const key = { garmentType, gender };
    if (!isChartKey(key)) {
      throw new NotFoundError(`Product #${productId} has no size chart`);
    }
    return this.read(key, false);
  }

  private async read(key: SizeChartKey, includeHidden: boolean): Promise<SizeChart> {
    const [cells, sizes] = await Promise.all([this.charts.findCells(key), this.options.listSizes(includeHidden)]);
    const bySize = new Map<string, Partial<Record<BodyMeasurement, number>>>();
    for (const { sizeId, measurement, valueMm } of cells) {
      bySize.set(sizeId, { ...bySize.get(sizeId), [measurement]: mmToCm(valueMm) });
    }
    const rows = sizes.flatMap(({ id, code, name, isHidden }) => {
      const values = bySize.get(id);
      return values ? [{ sizeId: id, code, name, isHidden, values }] : [];
    });
    return { ...key, columns: SIZE_CHART_COLUMNS[key.garmentType], rows };
  }
}
