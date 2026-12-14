import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { CartRepository } from '#src/modules/cart/services/contracts/cart.repository.js';
import { buildCartView } from '#src/modules/cart/models/cart-view.js';
import type { Cart, CartView } from '#src/modules/cart/models/cart.model.js';
import { CatalogService } from '#src/modules/catalog/services/catalog.service.js';

/** Dựng giỏ hiển thị: dòng giỏ từ `CartRepository`, tên và giá Biến thể từ `CatalogService`. */
@Injectable()
export class CartViewService {
  constructor(
    private readonly carts: CartRepository,
    private readonly catalog: CatalogService,
  ) {}

  async forCart(cart: Cart): Promise<CartView> {
    const items = await this.carts.listItems(cart.id);
    const summaries = await this.catalog.getVariantSummaries(items.map((item) => item.variantId));
    return buildCartView(cart, items, new Map(summaries.map((summary) => [summary.id, summary])));
  }

  async byId(cartId: string): Promise<CartView> {
    const cart = await this.carts.findById(cartId);
    if (!cart) throw new NotFoundError('Cart not found');
    return this.forCart(cart);
  }
}
