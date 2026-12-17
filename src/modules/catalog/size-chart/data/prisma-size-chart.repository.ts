import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { BodyMeasurement as PrismaBodyMeasurement } from '#src/generated/prisma/enums.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { SizeChartRepository } from '#src/modules/catalog/size-chart/services/contracts/size-chart.repository.js';
import type { BodyMeasurement, SizeChartCell, SizeChartKey } from '#src/modules/catalog/size-chart/models/size-chart.model.js';

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma và const trong domain lệch nhau. */
export const enumsMatchPrisma: SameValues<PrismaBodyMeasurement, BodyMeasurement> = true;

@Injectable()
export class PrismaSizeChartRepository extends SizeChartRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findCells(key: SizeChartKey): Promise<SizeChartCell[]> {
    return this.txHost.tx.sizeChartValue.findMany({
      where: { garmentType: key.garmentType, gender: key.gender },
      select: { sizeId: true, measurement: true, valueMm: true },
    });
  }

  async replaceRow(key: SizeChartKey, sizeId: string, cells: { measurement: BodyMeasurement; valueMm: number }[]): Promise<void> {
    const where = { garmentType: key.garmentType, gender: key.gender, sizeId };
    await this.txHost.tx.sizeChartValue.deleteMany({ where });
    await this.txHost.tx.sizeChartValue.createMany({ data: cells.map((c) => ({ ...where, measurement: c.measurement, valueMm: c.valueMm })) });
  }

  async deleteRow(key: SizeChartKey, sizeId: string): Promise<boolean> {
    const { count } = await this.txHost.tx.sizeChartValue.deleteMany({ where: { garmentType: key.garmentType, gender: key.gender, sizeId } });
    return count > 0;
  }
}
