import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { AdminProductService } from '#src/modules/catalog/product/services/admin-product.service.js';
import { AdminProductVariantService } from '#src/modules/catalog/product/services/admin-product-variant.service.js';
import { AdminProductImageService } from '#src/modules/catalog/product/services/admin-product-image.service.js';
import { CreateImageDto } from '#src/modules/catalog/product/admin/dto/create-image.dto.js';
import { UpdateImageDto } from '#src/modules/catalog/product/admin/dto/update-image.dto.js';
import { ImageResponseDto } from '#src/modules/catalog/product/api/dto/image-response.dto.js';
import { PresignImageDto } from '#src/modules/catalog/product/admin/dto/presign-image.dto.js';
import { PresignedImageUploadResponseDto } from '#src/modules/catalog/product/api/dto/presigned-image-upload-response.dto.js';
import { CreateProductDto } from '#src/modules/catalog/product/admin/dto/create-product.dto.js';
import { UpdateProductDto } from '#src/modules/catalog/product/admin/dto/update-product.dto.js';
import { AdminListProductsQueryDto } from '#src/modules/catalog/product/admin/dto/admin-list-products-query.dto.js';
import { CreateVariantDto } from '#src/modules/catalog/product/admin/dto/create-variant.dto.js';
import { UpdateVariantDto } from '#src/modules/catalog/product/admin/dto/update-variant.dto.js';
import { ProductResponseDto } from '#src/modules/catalog/product/api/dto/product-response.dto.js';
import { ProductDetailResponseDto } from '#src/modules/catalog/product/admin/dto/product-detail-response.dto.js';
import { PaginatedProductResponseDto } from '#src/modules/catalog/product/admin/dto/paginated-product-response.dto.js';
import { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { toImageResponse } from '#src/modules/catalog/product/api/mappers/product-image.mapper.js';
import { toProductResponse } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';
import { toAdminProductDetailResponse } from '#src/modules/catalog/product/admin/mappers/admin-product-detail.mapper.js';

const PRODUCT_NOT_FOUND: [404, string] = [404, 'Product not found'];
const VARIANT_NOT_FOUND: [404, string] = [404, 'Variant not found on this product'];

/**
 * Back-office catalog: đọc cho STAFF + ADMIN (mặc định của `/admin/*`), ghi chỉ
 * ADMIN (business/02 §3.2). Không có DELETE — dùng archive (BR-CAT-09).
 */
@ApiTags(API_TAGS.ADMIN_PRODUCTS.name)
@Authorize(Permission.CATALOG_PRODUCT_VIEW)
@Controller('admin/products')
export class AdminProductController {
  constructor(
    private readonly service: AdminProductService,
    private readonly images: AdminProductImageService,
    private readonly variants: AdminProductVariantService,
    private readonly storage: ImageStorage,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List products of any status (paginated, filterable by category/status, STAFF/ADMIN)' })
  @ApiOkResponse({ type: PaginatedProductResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async findAll(@Query() query: AdminListProductsQueryDto): Promise<PaginatedProductResponseDto> {
    const result = await this.service.findAll(query);
    return { ...result, data: result.data.map((product) => toProductResponse(product)) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product of any status with all its variants (STAFF/ADMIN)' })
  @ApiOkResponse({ type: ProductDetailResponseDto })
  @ApiErrorResponses(400, 401, 403, PRODUCT_NOT_FOUND)
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ProductDetailResponseDto> {
    return toAdminProductDetailResponse(await this.service.findOne(id), this.storage);
  }

  @Post()
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({ summary: 'Create a product; it starts as DRAFT (ADMIN only)' })
  @ApiCreatedResponse({ type: ProductResponseDto })
  @ApiErrorResponses(
    [400, 'Invalid body, or the category has subcategories (products go to leaf categories only)'],
    401,
    403,
    [404, 'Category not found'],
    [409, 'Product name already exists'],
  )
  async create(@Body() dto: CreateProductDto): Promise<ProductResponseDto> {
    return toProductResponse(await this.service.create(dto));
  }

  @Patch(':id')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({
    summary: 'Update a product; changing status follows DRAFT → ACTIVE ↔ ARCHIVED (ADMIN only)',
  })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiErrorResponses(
    [400, 'Invalid body or status transition, or the new category has subcategories (leaf categories only)'],
    401,
    403,
    [404, 'Product or category not found'],
    [409, 'Product name already exists'],
  )
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto): Promise<ProductResponseDto> {
    return toProductResponse(await this.service.update(id, dto));
  }

  @Post(':id/archive')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a product instead of deleting it; idempotent (ADMIN only)' })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiErrorResponses(400, 401, 403, PRODUCT_NOT_FOUND)
  async archive(@Param('id', ParseUUIDPipe) id: string): Promise<ProductResponseDto> {
    return toProductResponse(await this.service.archive(id));
  }

  @Post(':id/unarchive')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bring an archived product back to ACTIVE; idempotent (ADMIN only)' })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiErrorResponses([400, 'Product is still DRAFT'], 401, 403, PRODUCT_NOT_FOUND)
  async unarchive(@Param('id', ParseUUIDPipe) id: string): Promise<ProductResponseDto> {
    return toProductResponse(await this.service.unarchive(id));
  }

  @Post(':id/variants')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({ summary: 'Create a variant, atomically creating its inventory row (ADMIN only)' })
  @ApiCreatedResponse({ type: VariantResponseDto })
  @ApiErrorResponses(400, 401, 403, PRODUCT_NOT_FOUND, [409, 'SKU already exists'])
  async createVariant(@Param('id', ParseUUIDPipe) productId: string, @Body() dto: CreateVariantDto): Promise<VariantResponseDto> {
    return toVariantResponse(await this.variants.createVariant(productId, dto));
  }

  @Patch(':id/variants/:variantId')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({ summary: 'Update a variant (ADMIN only)' })
  @ApiOkResponse({ type: VariantResponseDto })
  @ApiErrorResponses(400, 401, 403, VARIANT_NOT_FOUND, [409, 'Price at or below a current or upcoming sale price (BR-PRC-05)'])
  async updateVariant(
    @Param('id', ParseUUIDPipe) productId: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: UpdateVariantDto,
  ): Promise<VariantResponseDto> {
    return toVariantResponse(await this.variants.updateVariant(productId, variantId, dto));
  }

  @Post(':id/variants/:variantId/archive')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a variant (stop selling it); idempotent (ADMIN only)' })
  @ApiOkResponse({ type: VariantResponseDto })
  @ApiErrorResponses(400, 401, 403, VARIANT_NOT_FOUND)
  async archiveVariant(
    @Param('id', ParseUUIDPipe) productId: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
  ): Promise<VariantResponseDto> {
    return toVariantResponse(await this.variants.setVariantStatus(productId, variantId, 'ARCHIVED'));
  }

  @Post(':id/variants/:variantId/unarchive')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bring an archived variant back to ACTIVE; idempotent (ADMIN only)' })
  @ApiOkResponse({ type: VariantResponseDto })
  @ApiErrorResponses(400, 401, 403, VARIANT_NOT_FOUND)
  async unarchiveVariant(
    @Param('id', ParseUUIDPipe) productId: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
  ): Promise<VariantResponseDto> {
    return toVariantResponse(await this.variants.setVariantStatus(productId, variantId, 'ACTIVE'));
  }

  @Post(':id/images/presign')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({
    summary: 'Sign a direct upload of one product image to storage',
    description:
      'JPEG, PNG or WebP, at most 5 MB. POST `fields` and the file (`file`) as multipart form to `uploadUrl`, then attach it with POST /admin/products/:id/images and the returned `storageKey`.',
  })
  @ApiCreatedResponse({ type: PresignedImageUploadResponseDto })
  @ApiErrorResponses(400, 401, 403, PRODUCT_NOT_FOUND, [503, 'Image storage is not configured or unavailable'])
  presignImage(@Param('id', ParseUUIDPipe) productId: string, @Body() dto: PresignImageDto): Promise<PresignedImageUploadResponseDto> {
    return this.images.presign(productId, dto);
  }

  @Post(':id/images')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({
    summary: 'Attach an uploaded image to a product color or as a shared image; isPrimary replaces that group primary',
    description: 'The file under `storageKey` is checked in storage: missing, too large or wrong format → 422.',
  })
  @ApiCreatedResponse({ type: ImageResponseDto })
  @ApiErrorResponses(
    [400, 'Invalid body, unknown color, or storageKey not issued for this product'],
    401,
    403,
    PRODUCT_NOT_FOUND,
    [422, 'Image not uploaded, larger than 5 MB, or not JPEG/PNG/WebP'],
    [503, 'Image storage is not configured or unavailable'],
  )
  async createImage(@Param('id', ParseUUIDPipe) productId: string, @Body() dto: CreateImageDto): Promise<ImageResponseDto> {
    return toImageResponse(await this.images.create(productId, dto), this.storage);
  }

  @Patch(':id/images/:imageId')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @ApiOperation({ summary: 'Update image metadata or make it the primary image of its color or of the shared images' })
  @ApiOkResponse({ type: ImageResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Image not found on this product'])
  async updateImage(
    @Param('id', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Body() dto: UpdateImageDto,
  ): Promise<ImageResponseDto> {
    return toImageResponse(await this.images.update(productId, imageId, dto), this.storage);
  }

  @Delete(':id/images/:imageId')
  @Authorize(Permission.CATALOG_PRODUCT_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove an image from a product and, best effort, from storage' })
  @ApiNoContentResponse({ description: 'Image removed' })
  @ApiErrorResponses(400, 401, 403, [404, 'Image not found on this product'])
  removeImage(@Param('id', ParseUUIDPipe) productId: string, @Param('imageId', ParseUUIDPipe) imageId: string) {
    return this.images.remove(productId, imageId);
  }
}
