import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ProductService } from '#src/modules/catalog/product/services/product.service.js';
import { StorefrontProductListService } from '#src/modules/catalog/product/services/storefront-product-list.service.js';
import { toProductListItemResponse } from '#src/modules/catalog/product/storefront/mappers/product-list-item.mapper.js';
import { ListProductsQueryDto } from '#src/modules/catalog/product/storefront/dto/list-products-query.dto.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import { StorefrontProductDetailResponseDto } from '#src/modules/catalog/product/storefront/dto/storefront-product-detail-response.dto.js';
import { PaginatedProductListResponseDto } from '#src/modules/catalog/product/storefront/dto/paginated-product-list-response.dto.js';
import { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';
import { PaginatedVariantResponseDto } from '#src/modules/catalog/product/storefront/dto/paginated-variant-response.dto.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';
import { toStorefrontProductDetailResponse } from '#src/modules/catalog/product/storefront/mappers/product-detail.mapper.js';

/** Storefront — công khai, chỉ đọc, chỉ thấy sản phẩm/biến thể ACTIVE. */
@ApiTags(API_TAGS.STOREFRONT_PRODUCTS.name)
@Controller('products')
export class ProductController {
  constructor(
    private readonly productsService: ProductService,
    private readonly productList: StorefrontProductListService,
    private readonly storage: ImageStorage,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List ACTIVE products with a price range (paginated, public)',
    description:
      'Search by name; filter by category (with descendants), gender, size, color, price and onSale; sort by newest, list price or discount. Includes bespoke-only products and suits: their price is the bespoke price from, or the sum of the suit components; size and color filters keep only products with a matching ACTIVE variant of their own.',
  })
  @ApiOkResponse({ type: PaginatedProductListResponseDto })
  @ApiErrorResponses(400, [404, 'Category not found or hidden'])
  async findAll(@Query() query: ListProductsQueryDto): Promise<PaginatedProductListResponseDto> {
    const result = await this.productList.findAll(query);
    return { ...result, data: result.data.map(toProductListItemResponse) };
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get an ACTIVE product by slug with its ACTIVE variants (public)' })
  @ApiOkResponse({ type: StorefrontProductDetailResponseDto })
  @ApiErrorResponses([404, 'Product not found'])
  async findOneBySlug(@Param('slug') slug: string): Promise<StorefrontProductDetailResponseDto> {
    return toStorefrontProductDetailResponse(await this.productsService.findOneBySlug(slug), this.storage);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an ACTIVE product with its ACTIVE variants (public)' })
  @ApiOkResponse({ type: StorefrontProductDetailResponseDto })
  @ApiErrorResponses(400, [404, 'Product not found'])
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<StorefrontProductDetailResponseDto> {
    return toStorefrontProductDetailResponse(await this.productsService.findOne(id), this.storage);
  }

  @Get(':id/variants')
  @ApiOperation({ summary: 'List ACTIVE variants of an ACTIVE product (paginated, public)' })
  @ApiOkResponse({ type: PaginatedVariantResponseDto })
  @ApiErrorResponses(400, [404, 'Product not found'])
  async findAllVariants(@Param('id', ParseUUIDPipe) productId: string, @Query() pagination: PaginationDto): Promise<PaginatedVariantResponseDto> {
    const result = await this.productsService.findAllVariants(productId, pagination);
    return { ...result, data: result.data.map(toVariantResponse) };
  }

  @Get(':id/variants/:variantId')
  @ApiOperation({ summary: 'Get an ACTIVE variant of an ACTIVE product (public)' })
  @ApiOkResponse({ type: VariantResponseDto })
  @ApiErrorResponses(400, [404, 'Variant not found on this product'])
  async findOneVariant(
    @Param('id', ParseUUIDPipe) productId: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
  ): Promise<VariantResponseDto> {
    return toVariantResponse(await this.productsService.findOneVariant(productId, variantId));
  }
}
