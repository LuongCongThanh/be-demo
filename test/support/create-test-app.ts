import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '#src/app.module.js';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';
import { configureApp } from '#src/bootstrap/configure-app.js';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { CloudinaryClient } from '#src/infrastructure/storage/cloudinary.client.js';
import { CategoryTranslationClient } from '#src/modules/catalog/category/data/translation/category-translation.client.js';
import { GoogleIdentityVerifier } from '#src/modules/auth/services/contracts/google-identity.verifier.js';
import { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import { GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { recordContractOperations } from './contract-operation-recorder.js';
import { FakeImageStorage } from './fake-image-storage.js';

const ALWAYS_ALLOW = { canActivate: () => true };

type TestAppOptions = {
  categoryTranslationClient?: Pick<CategoryTranslationClient, 'enabled' | 'translate'>;
  /**
   * Đồng hồ của app (thường là `FakeClock`), để spec tua giờ của luật nghiệp vụ qua HTTP (ADR 0016).
   * Chỉ code đọc `Clock` theo nó; `clock_timestamp()` trong SQL và hạn JWT vẫn theo giờ thật.
   */
  clock?: Clock;
  /** Replaces the Google ID token check (test/support/fake-google-identity-verifier.ts). */
  googleIdentityVerifier?: GoogleIdentityVerifier;
  /** Kho ảnh giả của spec (mặc định một `FakeImageStorage` mới: mọi key là JPEG 1 KB). */
  imageStorage?: FakeImageStorage;
  /** Hộp thư giả (test/support/mail-sink.ts) thay SMTP thật, để spec đọc link trong thư. */
  mailSender?: MailSender;
  /** GHN giả của spec (mặc định một `FakeGhnClient` mới: Tính thử hỏi phí GHN, spec không gọi GHN thật). */
  ghn?: GhnClient;
  /** Bộ sinh Mã đơn của spec (mặc định bộ sinh ngẫu nhiên thật), để tạo Mã đơn trùng. */
  orderNumberGenerator?: OrderNumberGenerator;
};

/**
 * Boots the app for e2e specs that exercise business logic (not rate
 * limiting itself). Both throttler guards are stubbed out — without this,
 * a spec file's own repeated calls to the same route (e.g. several
 * `/auth/login` attempts across different `it()` blocks) would trip the
 * real 429 limits added in 12-rate-limiting.md, for reasons unrelated to
 * what that spec is testing.
 *
 * Rate limiting itself is verified for real, unstubbed, in
 * `auth-rate-limiting.e2e-spec.ts`. The image storage adapter is replaced by
 * `FakeImageStorage` and GHN by `FakeGhnClient`, so specs never call Cloudinary or GHN.
 */
export async function createTestApp(options: TestAppOptions = {}): Promise<{ app: INestApplication; moduleFixture: TestingModule }> {
  const moduleBuilder = Test.createTestingModule({
    imports: [AppModule],
  })
    // `overrideGuard()`/`overrideProvider(APP_GUARD)` would only ADD a stub
    // alongside the real global guard, not replace it — APP_GUARD is a
    // `multi: true` token (see src/app.module.ts). Overriding the
    // `ThrottlerGuard` class provider directly is what actually disables it.
    .overrideProvider(ThrottlerGuard)
    .useValue(ALWAYS_ALLOW)
    .overrideGuard(EmailThrottlerGuard)
    .useValue(ALWAYS_ALLOW)
    .overrideProvider(CloudinaryClient)
    .useValue(options.imageStorage ?? new FakeImageStorage())
    .overrideProvider(GhnClient)
    .useValue(options.ghn ?? new FakeGhnClient());

  if (options.categoryTranslationClient) {
    moduleBuilder.overrideProvider(CategoryTranslationClient).useValue(options.categoryTranslationClient);
  }
  if (options.mailSender) {
    moduleBuilder.overrideProvider(MailSender).useValue(options.mailSender);
  }
  if (options.orderNumberGenerator) {
    moduleBuilder.overrideProvider(OrderNumberGenerator).useValue(options.orderNumberGenerator);
  }
  if (options.clock) {
    moduleBuilder.overrideProvider(Clock).useValue(options.clock);
  }
  if (options.googleIdentityVerifier) {
    moduleBuilder.overrideProvider(GoogleIdentityVerifier).useValue(options.googleIdentityVerifier);
  }

  const moduleFixture = await moduleBuilder.compile();

  const app = moduleFixture.createNestApplication();
  configureApp(app);
  recordContractOperations(app);
  await app.init();

  return { app, moduleFixture };
}
