import { applyDecorators, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import type { Request } from 'express';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { CLIENT_SURFACES, isClientSurface, type ClientSurface } from '#src/modules/auth/models/client-surface.js';

/** Header khai bề mặt client lúc đăng nhập; chỉ `POST /auth/login` và `POST /auth/google` đọc (auth.md §4.1). */
export const CLIENT_SURFACE_HEADER = 'X-Client-Surface';

const INVALID_SURFACE_MESSAGE = `${CLIENT_SURFACE_HEADER} header must be one of: ${CLIENT_SURFACES.join(', ')}`;

/** Đọc `X-Client-Surface`; thiếu hoặc giá trị lạ là lỗi của client: 400, không phải lỗi đăng nhập. */
export const RequiredClientSurface = createParamDecorator((_data: unknown, ctx: ExecutionContext): ClientSurface => {
  const value = ctx.switchToHttp().getRequest<Request>().headers[CLIENT_SURFACE_HEADER.toLowerCase()];
  if (!isClientSurface(value)) throw new InvalidInputError(INVALID_SURFACE_MESSAGE);
  return value;
});

/** OpenAPI: header bắt buộc ở route đăng nhập. */
export function ApiRequiredClientSurface() {
  return applyDecorators(
    ApiHeader({
      name: CLIENT_SURFACE_HEADER,
      required: true,
      enum: [...CLIENT_SURFACES],
      description:
        'The client surface signing in. `storefront` accepts only Customer accounts; `backoffice` accepts only Staff and Admin accounts. ' +
        'An account of the wrong type gets the same 401 as a wrong password. Missing or unknown value: 400.',
    }),
  );
}
