# 107-shared-rate-limit-store: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [107-shared-rate-limit-store](../../../docs/supporting/plan/tasks/todo/107-shared-rate-limit-store.md) — Rate limit dùng store Redis chung cho mọi instance |
| Code | `feature/107-shared-rate-limit-store` — commits: `git log --oneline --grep "107"` |
| Date | 2026-12-15 |
| Mode | full (slices S1, S2) |
| Results | unit 47/47 (spec của ticket) · e2e 19/19 (spec của ticket) · toàn bộ `npm test` 823/823, `npm run test:e2e` 382 đạt / 6 skip · real API — (capability tắt) |

## 1. Summary

AC01–AC05 đạt. `ThrottlerModule` và `EmailThrottlerGuard` đếm trên Redis qua port `RateLimitStore`, nên hai instance chia chung bộ đếm. Khi Redis lỗi, route có giới hạn riêng (mọi route Auth) trả `503`; route chỉ dùng mức chung vẫn cho qua; health không chạm Redis. Theo yêu cầu ở G1 (Q4), ticket thêm `TRUST_PROXY`. OpenAPI thêm response `503` cho 8 route Auth fail closed (không breaking, Contract Version tự tăng patch khi merge `dev`).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Hai instance chung một bộ đếm | `shared-rate-limit-store.e2e-spec.ts` TC-RL-001, 002, 007, 010; `email-throttler.guard.spec.ts` TC-RL-101..103 | Redis local (docker compose) | ✅ | `evidence/107-shared-rate-limit-store/e2e/AC01/` |
| AC02 | Redis lỗi: fail-closed theo Q1 | TC-RL-003, 004; `rate-limit.guard.spec.ts` TC-RL-104, 105; TC-RL-106 | `redis://127.0.0.1:1` (cổng đóng) | ✅ | `evidence/107-shared-rate-limit-store/e2e/AC02/` |
| AC03 | Thiếu email không đếm (Q2) | TC-RL-005, TC-RL-107 | — | ✅ | `evidence/107-shared-rate-limit-store/e2e/AC03/` |
| AC04 | Health không phụ thuộc Redis | TC-RL-006, TC-RL-109 | Redis chết | ✅ | `evidence/107-shared-rate-limit-store/e2e/AC04/` |
| AC05 | Biến môi trường và tài liệu | `env.validation.spec.ts` TC-RL-108; docs 01/03/05/12, `modules/auth.md`, ADR 0008 | — | ✅ | `evidence/107-shared-rate-limit-store/e2e/AC05/` |

Evidence index: `evidence/107-shared-rate-limit-store/INDEX.md`. Look first: `e2e/AC02/` (fail-closed / fail-open), `e2e/AC01/tc-rl-001/`.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | hard | `docs/canonical/testing/strategy.md:91` | Ghi "e2e chưa dùng Redis" | tài liệu test phải khớp | fixed: hướng dẫn `docker compose up -d redis`, xoá `rl:*` |
| S2 | judgement | `scripts/write-openapi.ts:38` | Sửa nested ternary không thuộc ticket | git-workflow "unrelated features" | reported: lỗi lint có trên HEAD, gate lint chặn file ticket chạm vào (thêm `REDIS_URL` giả); thứ tự sort không đổi. G2 quyết |
| S3 | judgement | `src/bootstrap/configure-app.ts:21` | `Number()` thừa | — | reported, giữ: biến đặt sau validate được đọc từ `process.env` dạng chuỗi; đã ghi comment |
| S4 | smell | `rate-limit-store.port.ts`, hai spec | Port gộp `increment` + `acquireOnce`; `FakeRateLimitStore` lặp ở 2 spec; khoá metadata thư viện chép tay; tuple `IncrementReply` | baseline | reported: chấp nhận (một store, một kết nối Redis; khoá metadata có test bảo vệ) |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `redis-rate-limit.store.ts` (script Lua) | Cửa sổ cố định, khác storage trong bộ nhớ (cửa sổ trượt): burst gần 2× ở biên | Q3 "giữ nguyên số và khoá" | fixed: cửa sổ trượt (sorted set, giờ Redis `TIME`), TC-RL-007 đỏ trước, xanh sau |
| P2 | missing | `shared-rate-limit-store.e2e-spec.ts` | Thiếu test 503 cho register, refresh, `PUT /me/password` | AC02, Q1 | fixed: thêm vào TC-RL-003 |
| P3 | missing | như trên | Thiếu case `TRUST_PROXY` mặc định bỏ qua `X-Forwarded-For` | Q4 | fixed: thêm TC-RL-010 (mặc định) |
| P4 | missing | `docs/openapi/openapi.json` | Swagger chưa khai `503` cho route có giới hạn riêng | spec §3 | fixed theo G2: `@ApiRateLimitStoreUnavailable()` trên 8 route, TC-RL-111 chống lệch |
| P5 | missing | TC-RL-105 | Không assert log warn / giới hạn 1 lần mỗi phút | Q1 | reported: hành vi phụ (log), không phải kết quả AC |
| P6 | missing | — | Không test Redis hồi phục sau khi chết | AC02 | reported: ioredis tự kết nối lại; nằm ngoài AC |
| P7 | missing | plan §1 | Ticket file và README kế hoạch chưa cập nhật | plan | cập nhật ở phase ship |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-RL-001, 002 (2 app → 429), 007 (store Redis), 010; TC-RL-101..103 | yes | unit dùng fake store; kết quả thật ở e2e |
| AC02 | TC-RL-003 (7 route 503), 004 (mức chung 200); TC-RL-104..106, 111 | yes | — |
| AC03 | TC-RL-005 (400 hai lần), TC-RL-107 | yes | — |
| AC04 | TC-RL-006 (ready 200 khi Redis chết), TC-RL-109 | yes | TC-RL-109 chỉ kiểm metadata; kết quả ở TC-RL-006 |
| AC05 | TC-RL-108 | yes | docs, `.env.example`, `ci.yml` kiểm bằng review |

### 4.4 Scope

`check-scope.mjs`: ok. File dùng chung đã đổi: `src/app.module.ts` (storage + guard), `.github/workflows/ci.yml` (service Redis cho e2e), `src/config/env.validation.ts`, `src/bootstrap/configure-app.ts`, `package.json` (`ioredis` ^5). Consumers: toàn bộ `npm test` và `npm run test:e2e`.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-15 | Phase 6: `guards.secretPaths` chỉ chặn file `.env` thật, cho phép template `.env.example` | `delivery.config.json` | `check-staged.mjs` OK |
| 2026-12-15 | G2: khai `503` trong OpenAPI | 3 controller Auth, `api-rate-limit-store-unavailable.decorator.ts`, `docs/openapi/openapi.json` | TC-RL-111 |
| 2026-12-15 | Q4: `TRUST_PROXY` (Express `trust proxy`, số hop) | `src/bootstrap/configure-app.ts`, `src/config/env.validation.ts`, `.env.example` | TC-RL-010, TC-RL-108 |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Production phải có Redis và đặt `TRUST_PROXY` đúng số hop sau LB; thiếu thì mọi client chung bộ đếm theo IP proxy | Cao khi triển khai | chủ dự án / vận hành |
| 3 | Đăng nhập vẫn khoá theo IP, chưa theo IP + email như 05 §7 (Q3, giữ hành vi cũ) | Thấp | backend |
| 6 | `npm run test:e2e` local đỏ 10 test auth (`Invalid URL`) khi `.env` để trống `FRONTEND_URL` (có sẵn, 12-configuration §5); đặt `FRONTEND_URL` thì 382/382 đạt | Thấp, chỉ local | người dùng |
| 4 | `npm run format:check` local đỏ vì file gitignore `.playwright-mcp/*.yml` (không thuộc repo); file được track đều đạt Prettier | Thấp, chỉ local | người dùng |
| 5 | Sửa lỗi lint có sẵn trên HEAD: nested ternary ở `scripts/write-openapi.ts:38` (file ticket chạm vào), thứ tự sort giữ nguyên | — | đã xong |

## 6. Data left on shared environments

Không có. Test chỉ ghi/xoá key `rl:*` trên Redis local.

## 7. Re-run

```bash
docker compose up -d redis
npx vitest run src/infrastructure/rate-limit src/modules/auth/api/guards/email-throttler.guard.spec.ts src/infrastructure/observability/health src/config
npx vitest run --config ./vitest.config.e2e.ts test/system/rate-limit test/shared/auth/auth-rate-limiting.e2e-spec.ts
node .claude/skills/delivering-tickets-be-demo/scripts/slice-gate.mjs --key 107-shared-rate-limit-store --label verify --trace
```
