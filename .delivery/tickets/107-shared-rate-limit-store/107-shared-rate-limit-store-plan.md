# 107-shared-rate-limit-store: Plan

Spec: [107-shared-rate-limit-store-spec.md](107-shared-rate-limit-store-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC04 | `src/infrastructure/rate-limit/*`, `src/app.module.ts`, `email-throttler.guard.ts`, `health.controller.ts`, `package.json`, `src/bootstrap/configure-app.ts` (Q4) | `src/infrastructure/rate-limit/rate-limit.guard.spec.ts`, `email-throttler.guard.spec.ts` (TC-RL-101..107), `src/infrastructure/observability/health/health.controller.spec.ts` (TC-RL-109) | — (TC-RL-001..006, 010 trong `test/system/rate-limit/shared-rate-limit-store.e2e-spec.ts`) | — |
| S2 | AC05 | `src/config/env.validation.ts`, `.env.example`, `.github/workflows/ci.yml`, docs | `env.validation.spec.ts` (TC-RL-108) | — | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `package.json`, `package-lock.json` | thêm `ioredis` (client BullMQ cũng dùng, khớp 04-data-flows §13) | — | — |
| AC01 | `src/infrastructure/rate-limit/rate-limit-store.port.ts`, `src/infrastructure/rate-limit/redis-rate-limit.store.ts`, `src/infrastructure/rate-limit/rate-limit.module.ts` (mới) | port `RateLimitStore` (abstract class, luật repo: không token Symbol) với `increment` (ThrottlerStorage, Lua INCR + PEXPIRE + khoá block) và `acquireOnce` (`SET NX PX`); adapter ioredis đọc `REDIS_URL`, `enableOfflineQueue: false`, `commandTimeout`, prefix `rl:`; lỗi → `RateLimitStoreUnavailableError` (`UnavailableError` → 503); module global | — | — |
| AC01 | `src/app.module.ts` | `ThrottlerModule.forRootAsync` với storage Redis; giữ `ttl 60_000, limit 20`; `APP_GUARD` trỏ guard mới | — | — |
| AC01 | `src/modules/auth/api/guards/email-throttler.guard.ts` | bỏ `Map` + `setInterval`; `SET rl:email:<route>:<sha256(email)> 1 PX 60000 NX`; giữ LIMIT 1, TTL 60 s, message 429 | — | — |
| AC02 | `src/infrastructure/rate-limit/rate-limit.guard.ts` (mới), `rate-limit-store-unavailable.error.ts` (mới) | `extends ThrottlerGuard`; store lỗi: route/class có `@Throttle` riêng → `503`, chỉ mức chung → cho qua + log warn (Q1a) | 503 `Rate limit store unavailable` | — |
| AC02 | `email-throttler.guard.ts` | Redis lỗi → `503` (mọi route gắn guard là route Auth) | như trên | — |
| AC02 | `src/infrastructure/rate-limit/api-rate-limit-store-unavailable.decorator.ts` (mới), `src/modules/auth/api/controllers/auth.controller.ts`, `src/modules/auth/api/controllers/password.controller.ts`, `src/modules/auth/api/controllers/account-password.controller.ts`, `src/modules/auth/api/controllers/rate-limit-openapi.spec.ts` (mới), `docs/openapi/openapi.json` | G2 (user yêu cầu): khai `503` cho 8 route fail closed; OpenAPI thêm response, không breaking | — | — |
| AC03 | `email-throttler.guard.ts` | thiếu email → không đếm, `return true`; ValidationPipe trả 400; mức IP chung vẫn áp (Q2a) | — | — |
| AC04 | `src/infrastructure/observability/health/health.controller.ts` | `@SkipThrottle()`: probe không chạm Redis, không bị 429 | — | — |
| AC05 | `src/config/env.validation.ts`, `.env.example` | `REDIS_URL` bắt buộc (`IsUrl` giao thức `redis`/`rediss`); bỏ nhãn `[PLANNED]` | — | — |
| AC05 | `.github/workflows/ci.yml` | service `redis:8-alpine` + `REDIS_URL` cho job `e2e-test` | — | — |
| AC05 | `scripts/write-openapi.ts` | thêm `REDIS_URL` giả vào placeholder để sinh OpenAPI | — | — |
| AC05 | `docs/canonical/architecture/05-auth-security.md`, `docs/canonical/architecture/03-api.md`, `docs/canonical/architecture/12-configuration.md`, `docs/canonical/architecture/modules/auth.md`, `docs/canonical/architecture/01-system.md`, `docs/canonical/testing/strategy.md`, `docs/canonical/adr/0008-redis-outage-degrades-not-unready.md` | store Redis, fail-closed theo Q1, khoá khi thiếu email (Q2), trạng thái triển khai ADR 0008 | — | — |
| AC05 | `docs/supporting/plan/tasks/todo/107-shared-rate-limit-store.md`, `docs/supporting/plan/README.md` | Kết quả, tick tiêu chí; rủi ro `trust proxy` (Q4) | — | — |
| AC01 | `src/bootstrap/configure-app.ts`, `src/config/env.validation.ts` | Q4 (user yêu cầu): `TRUST_PROXY` (số hop, mặc định 0 = tắt) → `app.set('trust proxy', n)`; IP lấy từ `X-Forwarded-For` qua đúng n proxy | — | — |
| AC01 | `test/support/rate-limit-keys.ts` (mới) | xoá key `rl:*` cho e2e | — | — |
| AC01 | `test/shared/auth/auth-rate-limiting.e2e-spec.ts` | `beforeEach` xoá key `rl:*` (bộ đếm giờ sống qua các test) | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `src/app.module.ts` | storage của `ThrottlerModule` khai ở đây | số giới hạn, token `ThrottlerGuard` cho `create-test-app.ts` override | mọi route |
| `.github/workflows/ci.yml` | e2e cần Redis thật (08-operations §12) | các bước còn lại | job `e2e-test` |
| `src/bootstrap/configure-app.ts` | `trust proxy` (Q4) | `TRUST_PROXY` trống = 0, hành vi cũ | `main.ts`, mọi e2e |
| `src/config/env.validation.ts` | biến mới | biến khác | `ConfigModule` |
| `package.json` | dependency `ioredis` | — | — |

## 2. Tests per AC

Test design: `.delivery/107-shared-rate-limit-store/test-design.json`. E2E (Vitest + supertest, Redis thật) ở `test/system/rate-limit/shared-rate-limit-store.e2e-spec.ts`; Redis "lỗi" = app thứ hai trỏ `REDIS_URL` vào cổng đóng.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `email-throttler.guard.spec.ts`: TC-RL-101 lần 1 qua, lần 2 cùng route + email 429; TC-RL-102 route khác không chung đếm; TC-RL-103 key không chứa email nguyên văn. `test/system/rate-limit/shared-rate-limit-store.e2e-spec.ts`: TC-RL-001 5 login ở app A, lần 6 ở app B → 429; TC-RL-002 forgot-password cùng email A rồi B → 429; TC-RL-007 store Redis: cửa sổ trượt và block như storage trong bộ nhớ; TC-RL-010 `TRUST_PROXY=1`: hai `X-Forwarded-For` khác nhau không chung bộ đếm login (Q4) | — | — | — |
| AC02 | `src/infrastructure/rate-limit/rate-limit.guard.spec.ts`: TC-RL-104 store lỗi + `@Throttle` riêng → 503; TC-RL-105 store lỗi + mức chung → qua. `email-throttler.guard.spec.ts`: TC-RL-106 Redis lỗi → 503. `src/modules/auth/api/controllers/rate-limit-openapi.spec.ts`: TC-RL-111 route fail closed khai 503 trong OpenAPI. `test/system/rate-limit/shared-rate-limit-store.e2e-spec.ts`: TC-RL-003 Redis chết, login/google/set-password/forgot-password → 503; TC-RL-004 route chỉ mức chung → không 503 | — | — | — |
| AC03 | `email-throttler.guard.spec.ts`: TC-RL-107 thiếu email → qua, không gọi Redis. `test/system/rate-limit/shared-rate-limit-store.e2e-spec.ts`: TC-RL-005 forgot-password thiếu email hai lần → 400 cả hai, không 429 | — | — | — |
| AC04 | `src/infrastructure/observability/health/health.controller.spec.ts`: TC-RL-109 controller mang `@SkipThrottle`. `test/system/rate-limit/shared-rate-limit-store.e2e-spec.ts`: TC-RL-006 Redis chết, app khởi động, `GET /health/ready` 200 | — | — | — |
| AC05 | `env.validation.spec.ts`: TC-RL-108 thiếu/sai giao thức `REDIS_URL` → lỗi; `TRUST_PROXY` âm → lỗi | — | — | — |

## 3. Test data (capability `real-api`)

Không dùng (capability tắt).

## 4. Shared-environment writes (approved at G1)

Không có. Local: Redis của `docker-compose.yml`; test chỉ xoá key `rl:*`.

## 5. External requests

Không có.

## 6. Test → evidence map

`.delivery/107-shared-rate-limit-store/evidence-map.json`: TC-RL-001 → AC01, TC-RL-003 → AC02, TC-RL-005 → AC03, TC-RL-006 → AC04, TC-RL-108 → AC05.
