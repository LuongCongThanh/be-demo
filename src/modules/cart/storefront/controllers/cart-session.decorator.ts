import { applyDecorators } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';

/** Header mang `sessionId` của giỏ Khách vãng lai (BR-CRT-01, BR-CRT-02). */
export const CART_SESSION_HEADER = 'X-Cart-Session';

/** Route giỏ vãng lai: header không bắt buộc; thiếu thì Backend tạo giỏ mới. */
export function ApiOptionalCartSession() {
  return ApiHeader({
    name: CART_SESSION_HEADER,
    required: false,
    description:
      'The `sessionId` returned by a previous guest cart response. Without it the Backend creates a new guest cart and returns its new `sessionId`.',
  });
}

/** `POST /cart/merge`: header bắt buộc; thiếu thì 400. */
export function ApiRequiredCartSession() {
  return applyDecorators(
    ApiHeader({
      name: CART_SESSION_HEADER,
      required: true,
      description: 'The `sessionId` of the guest cart to merge into the signed-in Customer cart.',
    }),
    ApiErrorResponses([400, `${CART_SESSION_HEADER} header is missing`]),
  );
}
