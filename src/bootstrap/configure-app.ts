import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Express } from 'express';
import cookieParser from 'cookie-parser';
import { AppLogger } from '#src/infrastructure/observability/logging/app-logger.js';

/**
 * Shared app configuration used by both `main.ts` and e2e test setup, so the
 * two never drift apart (see docs/canonical/conventions/api-rules.md §R10).
 */
export function configureApp(app: INestApplication) {
  // Đăng ký logger toàn cục có gắn request-id — mọi `new Logger(X.name)` sẵn
  // có trong codebase tự động dùng logger này, không cần sửa từng chỗ (xem
  // docs/canonical/conventions/error-logging-conventions.md).
  app.useLogger(new AppLogger());

  // Sau load balancer, `req.ip` (khoá rate limit) chỉ đúng khi tin đúng số proxy ở `TRUST_PROXY`
  // (Ticket 107, Q4). 0 = không tin `X-Forwarded-For`, giữ hành vi cũ. `Number()`: biến đặt sau bước validate
  // (ví dụ trong e2e) được `ConfigService` đọc thẳng từ `process.env` dưới dạng chuỗi.
  const trustedProxyHops = Number(app.get(ConfigService).get<number>('TRUST_PROXY') ?? 0);
  if (trustedProxyHops > 0) (app.getHttpAdapter().getInstance() as Express).set('trust proxy', trustedProxyHops);

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.setGlobalPrefix('api', { exclude: ['metrics'] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  // Express không tự parse cookie — cần middleware này để request.cookies có
  // giá trị (dùng ở /auth/refresh, /auth/logout để đọc refresh token).
  app.use(cookieParser());
}
