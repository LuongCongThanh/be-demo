import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { RateLimitModule } from '#src/infrastructure/rate-limit/rate-limit.module.js';
import { RateLimitStore } from '#src/infrastructure/rate-limit/rate-limit-store.port.js';
import { RateLimitGuard } from '#src/infrastructure/rate-limit/rate-limit.guard.js';
import { createClsModule } from '#src/infrastructure/database/cls.config.js';
import { IdempotencyModule } from '#src/infrastructure/idempotency/idempotency.module.js';
import { PrismaModule } from '#src/infrastructure/database/prisma.module.js';
import { ClockModule } from '#src/infrastructure/clock/clock.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { UserProfileModule } from '#src/modules/user-profile/user-profile.module.js';
import { HealthModule } from '#src/infrastructure/observability/health/health.module.js';
import { MetricsModule } from '#src/infrastructure/observability/metrics/metrics.module.js';
import { CatalogModule } from '#src/modules/catalog/catalog.module.js';
import { VoucherModule } from '#src/modules/voucher/voucher.module.js';
import { CheckoutModule } from '#src/modules/checkout/checkout.module.js';
import { validate } from '#src/config/env.validation.js';
import { AllExceptionsFilter } from '#src/http/filters/all-exceptions.filter.js';
import { RequestIdMiddleware } from '#src/http/middleware/request-id.middleware.js';
import { CartModule } from '#src/modules/cart/cart.module.js';
import { FulfillmentModule } from '#src/modules/fulfillment/fulfillment.module.js';
import { ReturnsRefundsModule } from '#src/modules/returns-refunds/returns-refunds.module.js';
import { InventoryModule } from '#src/modules/inventory/inventory.module.js';
import { ConsentEvidenceModule } from '#src/composition/consent-evidence.module.js';
import { InventoryDirectoriesModule } from '#src/composition/inventory-directories.module.js';
import { OrderDirectoryModule } from '#src/composition/order-directory.module.js';
import { CheckoutSettingsModule } from '#src/composition/checkout-settings.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate }),
    // Default cho mọi route không khai @Throttle() riêng — 20 request/phút/IP
    // (quyết định #11, docs/auth-playbook/00-overview.md). Bộ đếm nằm trên Redis
    // (`RateLimitStore`) nên mọi instance chia chung (Ticket 107).
    RateLimitModule,
    ThrottlerModule.forRootAsync({
      inject: [RateLimitStore],
      useFactory: (storage: RateLimitStore) => ({ throttlers: [{ name: 'default', ttl: 60_000, limit: 20 }], storage }),
    }),
    // Middleware của Cls mở ngữ cảnh CLS cho mỗi request HTTP (cần cho
    // `TransactionHost`). Không dựa vào thứ tự mount so với RequestIdMiddleware:
    // `RequestContext` dùng AsyncLocalStorage riêng, độc lập với CLS.
    createClsModule({ mountMiddleware: true }),
    PrismaModule,
    ClockModule,
    IdempotencyModule,
    AuthModule,
    UserProfileModule,
    HealthModule,
    MetricsModule,
    CatalogModule,
    VoucherModule,
    CheckoutModule,
    CartModule,
    InventoryModule,
    FulfillmentModule,
    ReturnsRefundsModule,
    ConsentEvidenceModule,
    InventoryDirectoriesModule,
    CheckoutSettingsModule,
    OrderDirectoryModule,
  ],
  providers: [
    // `useExisting` (not `useClass`) so `ThrottlerGuard` is also reachable as
    // its own overridable provider — APP_GUARD is a `multi: true` token, so
    // `overrideProvider(APP_GUARD)` in e2e tests would only ADD a stub guard
    // alongside the real one instead of replacing it. Overriding the
    // `ThrottlerGuard` class token directly (what this indirection enables)
    // is what actually disables it in tests that aren't testing rate
    // limiting itself (see test/support/create-test-app.ts).
    // `RateLimitGuard` thêm hành vi khi Redis lỗi (fail closed cho route có `@Throttle`
    // riêng, fail open cho mức chung); vẫn đăng ký dưới token `ThrottlerGuard`.
    { provide: ThrottlerGuard, useClass: RateLimitGuard },
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
    // Cùng lý do `useExisting` như trên — APP_FILTER cũng là token multi:
    // true (xem docs/canonical/conventions/error-logging-conventions.md).
    AllExceptionsFilter,
    { provide: APP_FILTER, useExisting: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
