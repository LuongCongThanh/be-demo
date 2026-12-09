import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import {
  BusinessError,
  type ErrorCode,
  ConflictError,
  ForbiddenError,
  InvalidInputError,
  NotFoundError,
  UnauthenticatedError,
  UnavailableError,
  UnprocessableError,
} from '#src/common/errors/business-errors.js';
import { Prisma } from '#src/generated/prisma/client.js';
import { getUniqueConstraintTarget } from '#src/infrastructure/database/prisma-error.util.js';
import { RequestContext } from '#src/infrastructure/observability/logging/request-context.js';

const BUSINESS_ERROR_STATUS: [abstract new (...args: never[]) => BusinessError, number][] = [
  [NotFoundError, HttpStatus.NOT_FOUND],
  [ConflictError, HttpStatus.CONFLICT],
  [InvalidInputError, HttpStatus.BAD_REQUEST],
  [UnprocessableError, HttpStatus.UNPROCESSABLE_ENTITY],
  [UnauthenticatedError, HttpStatus.UNAUTHORIZED],
  [ForbiddenError, HttpStatus.FORBIDDEN],
  [UnavailableError, HttpStatus.SERVICE_UNAVAILABLE],
];

interface ResolvedError {
  status: number;
  message: string | string[];
  /** Chỉ lỗi nghiệp vụ mang `code` (ADR 0025); không có thì bỏ hẳn trường khỏi body. */
  code?: ErrorCode;
}

// Safety net cho MỌI exception (HttpException, Prisma, hay lỗi không lường
// trước) — chuẩn hoá 1 shape response lỗi duy nhất cho toàn app. Không thay
// thế domain error nên ném rõ ràng ở service (xem docs/canonical/conventions/error-logging-conventions.md
// và docs/canonical/conventions/api-rules.md §R2 — pre-check vẫn phải giữ, filter chỉ là lớp
// cuối cùng).
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = RequestContext.getRequestId();
    const { status, message, code } = this.resolve(exception);

    // Chỉ log lỗi 5xx (không lường trước) — lỗi 4xx (400/401/403/404/409...)
    // là luồng nghiệp vụ dự kiến, log ra sẽ chỉ tạo noise trong log server.
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    response.status(status).json({ statusCode: status, message, ...(code && { code }), requestId });
  }

  private resolve(exception: unknown): ResolvedError {
    if (exception instanceof BusinessError) {
      const match = BUSINESS_ERROR_STATUS.find(([type]) => exception instanceof type);
      // Lỗi nghiệp vụ chưa được ánh xạ là lỗi lập trình: 500 + message chung,
      // message thật chỉ vào log (qua stack ở `catch`).
      if (!match) return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' };
      return { status: match[1], message: exception.message, code: exception.code };
    }

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const message =
        typeof body === 'string' ? body : (((body as Record<string, unknown>).message as string | string[] | undefined) ?? exception.message);
      return { status: exception.getStatus(), message };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.resolvePrismaError(exception);
    }

    return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' };
  }

  private resolvePrismaError(exception: Prisma.PrismaClientKnownRequestError): ResolvedError {
    switch (exception.code) {
      case 'P2002': {
        const target = getUniqueConstraintTarget(exception)?.join(', ');
        const message = target ? `Giá trị đã tồn tại cho field: ${target}` : 'Giá trị đã tồn tại';
        return { status: HttpStatus.CONFLICT, message };
      }
      case 'P2003':
        return {
          status: HttpStatus.CONFLICT,
          message: 'Bản ghi đang được tham chiếu bởi dữ liệu khác, không thể thực hiện thao tác',
        };
      case 'P2011':
        return { status: HttpStatus.BAD_REQUEST, message: 'Thiếu giá trị bắt buộc cho một trường dữ liệu' };
      case 'P2014':
        return {
          status: HttpStatus.CONFLICT,
          message: 'Thao tác vi phạm quan hệ bắt buộc giữa các bản ghi',
        };
      case 'P2025':
        return { status: HttpStatus.NOT_FOUND, message: 'Record không tồn tại' };
      default:
        return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' };
    }
  }
}
