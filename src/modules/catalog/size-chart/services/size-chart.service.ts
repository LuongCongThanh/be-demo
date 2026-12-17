import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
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
  ) {}

  getChart(garmentType: string, gender: string): Promise<SizeChart> {
    return this.read(assertChartKey(garmentType, gender), true);
  }

  async upsertRow(garmentType: string, gender: string, sizeId: string, values: Record<string, unknown>): Promise<SizeChart> {
    const key = assertChartKey(garmentType, gender);
    const cells = toRowCells(key.garmentType, values);
    if (!(await this.options.findSize(sizeId))) {
      throw new NotFoundError(`Size #${sizeId} not found`);
    }
    await this.transactionRunner.run(() => this.charts.replaceRow(key, sizeId, cells));
    return this.read(key, true);
  }

  async deleteRow(garmentType: string, gender: string, sizeId: string): Promise<void> {
    const key = assertChartKey(garmentType, gender);
    if (!(await this.charts.deleteRow(key, sizeId))) {
      throw new NotFoundError(`Size #${sizeId} has no row in the ${key.garmentType} ${key.gender} size chart`);
    }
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
