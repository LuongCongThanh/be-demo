import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { FabricRepository } from '#src/modules/catalog/fabric/services/contracts/fabric.repository.js';
import { assertFabricSpecs, assertSelectableColor } from '#src/modules/catalog/fabric/models/fabric.rules.js';
import type { Fabric, FabricChanges, FabricFilter, NewFabric } from '#src/modules/catalog/fabric/models/fabric.model.js';
import { ProductOptionService } from '#src/modules/catalog/product-option/services/product-option.service.js';
import { ProductService } from '#src/modules/catalog/product/services/product.service.js';

/**
 * Vải của May đo (BR-CAT-24). Chỉ hiện/ẩn; xoá chỉ được khi chưa Sản phẩm nào liệt kê (BR-CAT-24.4, 409).
 * Màu chọn mới phải đang hiện (Q10); Vải đã gắn một màu bị ẩn sau đó giữ nguyên. Ẩn Vải làm một Sản phẩm `ACTIVE` mất
 * Phương thức bán hợp lệ cuối cùng thì bị từ chối (BR-CAT-20.5).
 */
@Injectable()
export class FabricService {
  constructor(
    private readonly fabrics: FabricRepository,
    private readonly options: ProductOptionService,
    private readonly products: ProductService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  list(): Promise<Fabric[]> {
    return this.fabrics.list();
  }

  listVisible(filter: FabricFilter): Promise<Fabric[]> {
    return this.fabrics.listVisible(filter);
  }

  async findOrFail(id: string): Promise<Fabric> {
    const fabric = await this.fabrics.find(id);
    if (!fabric) throw new NotFoundError(`Fabric #${id} not found`);
    return fabric;
  }

  async create(input: NewFabric): Promise<Fabric> {
    assertFabricSpecs(input);
    await this.assertColor(input.colorId);
    return this.fabrics.create(input);
  }

  async update(id: string, changes: FabricChanges): Promise<Fabric> {
    assertFabricSpecs(changes);
    const current = await this.findOrFail(id);
    if (changes.colorId !== undefined && changes.colorId !== current.color.id) await this.assertColor(changes.colorId);
    if (changes.isHidden !== true || current.isHidden) return this.fabrics.update(id, changes);
    // Ghi ẩn trước (khoá dòng Vải), rồi kiểm Sản phẩm đang dùng; vi phạm thì giao dịch hoàn tác.
    return this.transactionRunner.run(async () => {
      const hidden = await this.fabrics.update(id, changes);
      await this.products.assertFabricHideAllowed(id);
      return hidden;
    });
  }

  async remove(id: string): Promise<void> {
    await this.findOrFail(id);
    await this.fabrics.delete(id);
  }

  private async assertColor(colorId: string): Promise<void> {
    assertSelectableColor(await this.options.findColor(colorId));
  }
}
