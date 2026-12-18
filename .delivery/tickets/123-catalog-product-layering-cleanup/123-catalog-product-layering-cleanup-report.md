# 123-catalog-product-layering-cleanup: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [123-catalog-product-layering-cleanup](../../../docs/supporting/plan/tasks/done/123-catalog-product-layering-cleanup.md) — Dọn tầng và trùng lặp trong feature Product của Catalog |
| Code | `chore/123-catalog-product-layering-cleanup` |
| Date | 2026-12-18 |
| Mode | full (S1, S2, S3) |
| Results | unit 723/723 (ticket-focused 114/114) · Catalog E2E 97/97 · full E2E 468/474 (6 pending) · full verify gate GREEN |

## 1. Summary

Ticket 123 đã hoàn tất ba slice refactor mà không đổi API hoặc response. Service trả application/domain result, controller gọi mapper; ReadyToWearStats và publish-state được chuyển/gom đúng lớp; convention checker siết `.util.ts`; repository lock dùng `lockForUpdate`.

Unit suite toàn repo đạt 723/723; 114 test liên quan ticket đạt 114/114. Ba Catalog E2E specs đạt 97/97; full E2E trước đó đạt 468/474, 6 pending, 0 failed. Sau khi người dùng mở rộng phạm vi, cả năm file Prettier báo lỗi đã được format và full verify gate xanh, gồm `script:format` và `script:migrate-drift`.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Application result keeps integer price and omits storage IDs; Admin/Storefront responses retain public fields, variants and images (`product.service.spec.ts:32-38`, `test/admin/catalog/products.e2e-spec.ts:232-239`, `test/admin/catalog/product-images.e2e-spec.ts:114-123`, `test/storefront/catalog/products.e2e-spec.ts:286-304`). | Product/controller specs | Mocked services / seeded product | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |
| AC02 | Ready-to-wear prices and stock reflect ACTIVE variants and availability (`product.service.spec.ts:53-67`, `admin-product.service-offering.spec.ts:93-119`). | Product/offering specs | Mocked inventory | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |
| AC03 | Fixture proves `.util.ts` in both services and controllers is rejected (`scripts/check-conventions.spec.ts:98-107`). | Convention spec | Filesystem fixture | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |
| AC04 | Existing publishable/rejected offering and variant states remain unchanged (`admin-product.service-offering.spec.ts:140-207`, `admin-product.service-lifecycle.spec.ts:190-220`). | Offering/lifecycle specs | Mocked variants/images | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |
| AC05 | Offering fields map correctly, including omission and null (`product-offering-input.spec.ts:5-13`); typecheck covers `keyof OfferingColumns`. | Input spec + typecheck | Input variants | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |
| AC06 | Renamed input module resolves and preserves conversion assertions (`product-offering-input.spec.ts:5-13`). | Input spec + typecheck | Source compile | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |
| AC07 | Response excludes storage columns and retains mapped Bespoke output (`product-offering.mapper.spec.ts:53-60`); `toBespoke` is module-private (`product-offering.mapper.ts:27`). | Mapper spec | Product response mapper | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |
| AC08 | Regression observes row lock before sale-price validation (`admin-product.service-lifecycle.spec.ts:239-245`); product/category and image lock assertions remain green (`admin-product.service.spec.ts:83-92`, `admin-product-image.service.spec.ts:154-165`). | Lock/order specs | Mocked transaction | ✅ | [evidence index](../../evidence/123-catalog-product-layering-cleanup/INDEX.md) |

Evidence index: [INDEX.md](../../evidence/123-catalog-product-layering-cleanup/INDEX.md). Assertion sources are committed test files; the machine-readable gate results are in [verification.json](../../123-catalog-product-layering-cleanup/verification.json). Raw execution logs are local-only and excluded by the repository's `logs` ignore rule.

### Verification

Lint, typecheck, unit tests, boundaries, conventions, Swagger, secrets, format, migration drift, scope, and AC trace are green. The targeted Catalog E2E specs are green; full E2E has 6 pending and no failures. The test database has 38 migrations and no pending migrations; `migrate deploy` made no changes, and the schema-drift check found no difference.

The default `.env` target is `nestjs_demo`, not a test database, so no migration or verification write was made to it. Migration status, deploy and drift verification used `.env.test`, which targets `nestjs_demo_test`.

## 3. External requests

None.

## 4. Code review

Two separate main-session passes (Standards before Spec); shared checkout and repository context disclosed. Fixed point `HEAD`; Standards used `logs/review-standards.diff`, Spec used `logs/review-spec.diff` plus `logs/review-test-titles.txt`.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| — | — | — | No actionable standards findings identified | Repository conventions | ✅ |

### 4.2 Spec

| # | Kind | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | Fix | `src/modules/catalog/product/services/admin-product-variant.service.ts:67` | Price validation ran before locking the variant, allowing a concurrent sale-price change to race the check. Lock now precedes validation; regression test failed before and passes after. | AC08, ticket line 24 | Fixed |

### 4.3 AC ↔ test

| AC | Assertion evidence | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | Product service result and Admin/Storefront product, image response assertions; see section 2. | Yes | API response shape preserved |
| AC02 | ACTIVE variant stats and inventory outcomes in Product/Admin specs. | Yes | Inventory mocked |
| AC03 | Fixture assertions reject both `.util.ts` folder cases. | Yes | Convention command green |
| AC04 | Publish and variant lifecycle acceptance/rejection outcomes. | Yes | Existing behavior preserved |
| AC05-AC06 | Offering conversion assertions and typecheck of renamed type module. | Yes | Omitted/null inputs covered |
| AC07 | Product offering response assertion and direct source visibility check. | Yes | No response change |
| AC08 | Lock-before-check regression plus product/category and image lock assertions. | Yes | Review-round tests and the refreshed full verification gate pass |

### 4.4 Scope

`check-scope`: scope green; no unplanned ticket files.

### 4.5 Requested changes

- Format all five files reported by `script:format`, including both local settings files. `npm run format:check` passes.
- Apply committed migrations to the confirmed local `nestjs_demo_test` database only. It had no pending migrations; `migrate deploy` made no changes, and the migration-drift check passes.
- Re-reviewed the expanded diff and verification evidence; no new Standards or Spec findings.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Direct Prisma commands using the default `.env` target `nestjs_demo`; local migration-drift verification must use the configured `*_test` database. No write was made to `nestjs_demo`. | Informational | Repo maintainer |

## 6. Data left on shared environments

None.

## 7. Re-run

```bash
npx vitest run src/modules/catalog/product/services/admin-product.service.spec.ts src/modules/catalog/product/services/admin-product.service-offering.spec.ts src/modules/catalog/product/services/admin-product.service-lifecycle.spec.ts src/modules/catalog/product/services/admin-product.service-garment.spec.ts src/modules/catalog/product/services/product.service.spec.ts src/modules/catalog/product/services/admin-product-image.service.spec.ts src/modules/catalog/product/models/product-offering-input.spec.ts src/modules/catalog/product/api/mappers/product-offering.mapper.spec.ts scripts/check-conventions.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/products.e2e-spec.ts test/admin/catalog/product-images.e2e-spec.ts test/storefront/catalog/products.e2e-spec.ts
npm run format:check
npx prisma migrate status --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
npx prisma migrate diff --config prisma7.config.ts --from-config-datasource --to-schema prisma/schema --exit-code
```

For Prisma commands, set `DATABASE_URL` from `.env.test` first; the default `.env` targets the non-test database `nestjs_demo`.
