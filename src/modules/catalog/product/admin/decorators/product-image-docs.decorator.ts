import { applyDecorators, HttpCode, HttpStatus } from '@nestjs/common';
import type { ApiOperationOptions } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';

/**
 * Quyền, mã trạng thái và lỗi Swagger của bốn route ảnh trên `AdminProductController` (ticket 89: giữ controller dưới
 * 200 dòng mà không tách class, vì tách sẽ đổi `operationId` của OpenAPI). `@ApiOperation` và response thành công vẫn khai
 * ở controller (`swagger:check` R8 đọc chúng trên route); nội dung `@ApiOperation` là hằng số ở đây.
 */
const MANAGE = () => Authorize(Permission.CATALOG_PRODUCT_MANAGE);
const PRODUCT_NOT_FOUND: [404, string] = [404, 'Product not found'];
const IMAGE_NOT_FOUND: [404, string] = [404, 'Image not found on this product'];
const STORAGE_UNAVAILABLE: [503, string] = [503, 'Image storage is not configured or unavailable'];

export const PRESIGN_OPERATION: ApiOperationOptions = {
  summary: 'Sign a direct upload of one product image to storage',
  description:
    'JPEG, PNG or WebP, at most 5 MB. POST `fields` and the file (`file`) as multipart form to `uploadUrl`, then attach it with POST /admin/products/:id/images and the returned `storageKey`.',
};

export const CREATE_OPERATION: ApiOperationOptions = {
  summary: 'Attach an uploaded image to a product color or as a shared image; isPrimary replaces that group primary',
  description: 'The file under `storageKey` is checked in storage: missing, too large or wrong format → 422.',
};

export const UPDATE_OPERATION: ApiOperationOptions = {
  summary: 'Update image metadata or make it the primary image of its color or of the shared images',
};

export const REMOVE_OPERATION: ApiOperationOptions = { summary: 'Remove an image from a product and, best effort, from storage' };

export function PresignImageDocs() {
  return applyDecorators(MANAGE(), ApiErrorResponses(400, 401, 403, PRODUCT_NOT_FOUND, STORAGE_UNAVAILABLE));
}

export function CreateImageDocs() {
  return applyDecorators(
    MANAGE(),
    ApiErrorResponses(
      [400, 'Invalid body, unknown color, or storageKey not issued for this product'],
      401,
      403,
      PRODUCT_NOT_FOUND,
      [422, 'Image not uploaded, larger than 5 MB, or not JPEG/PNG/WebP'],
      STORAGE_UNAVAILABLE,
    ),
  );
}

export function UpdateImageDocs() {
  return applyDecorators(MANAGE(), ApiErrorResponses(400, 401, 403, IMAGE_NOT_FOUND));
}

export function RemoveImageDocs() {
  return applyDecorators(MANAGE(), HttpCode(HttpStatus.NO_CONTENT), ApiErrorResponses(400, 401, 403, IMAGE_NOT_FOUND));
}
