import { Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { assertPublishable, isPublishable } from '#src/modules/catalog/product/models/product-offering.rules.js';
import { GarmentType, type Gender, type Product } from '#src/modules/catalog/product/models/product.model.js';
import { assertSuitComponents, type SuitComponentLink } from '#src/modules/catalog/product/models/suit.rules.js';
import { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { SuitComponentRepository } from '#src/modules/catalog/product/services/contracts/suit-component.repository.js';

/**
 * Món của Bộ vest (BR-CAT-26, ADR 0020). Thứ tự khoá: món rồi Bộ vest, ở cả lần liên kết (món `FOR SHARE`) lẫn thao tác
 * trên món (món `FOR UPDATE`), nên hai luồng không chờ vòng nhau. Đăng bán Bộ vest chỉ khoá Bộ vest rồi đọc món đã commit.
 */
@Injectable()
export class AdminSuitService {
  constructor(
    private readonly products: ProductRepository,
    private readonly suits: SuitComponentRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /** Thay cả danh sách món (Q1); Nháp được thiếu món (BR-CAT-28.2), món đã nhập vẫn phải đúng loại, Giới tính. */
  setComponents(suitId: string, productIds: string[]): Promise<SuitComponentLink[]> {
    const wanted = [...new Set(productIds)];
    return this.transactionRunner.run(async () => {
      const candidates = await this.suits.lockCandidatesForShare(wanted);
      await this.products.lockProduct(suitId);
      const suit = await this.products.findById(suitId);
      if (!suit) throw new NotFoundError(`Product #${suitId} not found`);
      await this.suits.replace(suitId, assertSuitComponents(suit, wanted, candidates));
      // BR-CAT-20.5: gỡ món làm Bộ vest `ACTIVE` mất Phương thức bán hợp lệ cuối bị từ chối; giao dịch hoàn tác lần ghi.
      if (suit.status === 'ACTIVE') assertPublishable({ ...suit, ...(await this.products.publishCounts(suit)) });
      return this.suits.listLinks(suitId);
    });
  }

  /**
   * BR-CAT-20.5: gọi trong giao dịch, sau khi đã khoá và ghi món. Từ chối khi một Bộ vest `ACTIVE` dùng món này mất
   * Phương thức bán hợp lệ cuối cùng (Q9: mọi lần ghi đổi điều kiện Hàng có sẵn của món).
   */
  async assertSuitsStillPublishable(componentId: string): Promise<void> {
    const losing: string[] = [];
    for (const suitId of await this.suits.lockActiveReadyToWearSuitsUsing(componentId)) {
      const suit = await this.products.findById(suitId);
      if (suit && !isPublishable({ ...suit, ...(await this.products.publishCounts(suit)) })) losing.push(suitId);
    }
    if (losing.length > 0) {
      throw new InvalidInputError(
        `This change leaves ACTIVE suits without a valid offering (ready-to-wear needs an ACTIVE jacket and trousers with valid ready-to-wear): ${losing.join(', ')}`,
      );
    }
  }

  /**
   * Q5, BR-CAT-26.1, 28.3: món đang liên kết và Bộ vest có món không đổi Loại trang phục hay Giới tính; Sản phẩm đã có
   * Biến thể không đổi sang Bộ vest. Gọi dưới khoá dòng Sản phẩm.
   */
  async assertGarmentChangeAllowed(current: Product, next: { garmentType: GarmentType | null; gender: Gender }): Promise<void> {
    if (current.garmentType === next.garmentType && current.gender === next.gender) return;
    if (await this.suits.isComponent(current.id)) {
      throw new InvalidInputError('A product linked to a suit cannot change garment type or gender; unlink it first');
    }
    if (current.garmentType === GarmentType.SUIT && (await this.suits.hasComponents(current.id))) {
      throw new InvalidInputError('A suit with linked components cannot change garment type or gender; unlink them first');
    }
    if (next.garmentType === GarmentType.SUIT && current.garmentType !== GarmentType.SUIT && (await this.suits.hasVariants(current.id))) {
      throw new InvalidInputError('A product with variants cannot become a suit: a suit has no variants of its own');
    }
  }
}
