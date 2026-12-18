# 123-catalog-product-layering-cleanup: Plan

Spec: [123-catalog-product-layering-cleanup-spec.md](123-catalog-product-layering-cleanup-spec.md). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02 | `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product-image.service.ts`, `src/modules/catalog/product/services/ready-to-wear-stats.service.ts`, `src/modules/catalog/product/services/ready-to-wear-stats.util.ts`, `src/modules/catalog/product/models/ready-to-wear-stats.model.ts`, `src/modules/catalog/product/models/variant-result.model.ts`, `src/modules/catalog/product/api/mappers/variant-response.mapper.ts`, `src/modules/catalog/product/admin/controllers/admin-product.controller.ts`, `src/modules/catalog/product/storefront/controllers/product.controller.ts`, `src/modules/catalog/catalog.module.ts`, `src/modules/catalog/product/testing/product-test-services.ts` | Existing Product service specs | — | — |
| S2 | AC04, AC05, AC06, AC07 | `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product.service-offering.spec.ts`, `src/modules/catalog/product/services/product-publish-state.service.ts`, `src/modules/catalog/product/models/product-offering-input.ts`, `src/modules/catalog/product/models/product-offering-input.spec.ts`, `src/modules/catalog/product/models/product-offering-input.rules.ts`, `src/modules/catalog/product/models/product-offering-input.rules.spec.ts`, `src/modules/catalog/product/admin/dto/offering-input.dto.ts`, `src/modules/catalog/product/api/mappers/product-offering.mapper.ts`, `src/modules/catalog/catalog.module.ts`, `src/modules/catalog/product/testing/product-test-services.ts` | Offering and mapper specs | — | S1 |
| S3 | AC03, AC08 | `scripts/check-conventions.ts`, `scripts/check-conventions.spec.ts`, `src/modules/catalog/product/services/contracts/product.repository.ts`, `src/modules/catalog/product/data/prisma-product.repository.ts`, `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product-image.service.ts`, `src/modules/catalog/product/services/admin-product.service-lifecycle.spec.ts`, `docs/canonical/architecture/04-data-flows.md` | `scripts/check-conventions.spec.ts`, `admin-product.service-lifecycle.spec.ts`, Admin Product, Variant, and Image specs | — | S1, S2 |

Ticket-flow closure after the PR number is assigned updates `docs/supporting/plan/README.md`, `docs/supporting/plan/tasks/done/123-catalog-product-layering-cleanup.md`, and the backlink in `docs/supporting/plan/tasks/done/80-product-offerings-publish-rule.md`.

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | Catalog Product services, Admin/Storefront controllers, response mappers | Services return application results; controllers map DTO. | None | Preserve existing |
| AC02 | ReadyToWearStatsService/model; remove util file | I/O and stats type move to allowed layers. | None | Preserve stock/price output |
| AC03 | `scripts/check-conventions.ts`, `scripts/check-conventions.spec.ts` | Reject `.util.ts` suffix in services/controllers. | None | Convention error |
| AC04 | Publish-state service; Admin Product/Variant services | Centralize active-variant count and publishability checks. | Existing errors | Preserve |
| AC05 | Offering input/model and AdminProductService | Use `keyof OfferingColumns`. | None | Type-only |
| AC06 | Rename offering input rules file/spec | Name describes input/types, not rules. | None | No behavior |
| AC07 | Offering mapper | Remove export from `toBespoke`. | None | No behavior |
| AC08 | Product repository/Prisma adapter; lock callers; 04-data-flows | Use `{ lockForUpdate: true }`; document lock orders. | None | Preserve transaction errors |

Shared files:

| File | Why | Default | Consumers |
| --- | --- | --- | --- |
| ProductRepository | Lock contract used by Product and Variant writes | Existing behavior unchanged | AdminProduct, AdminVariant, AdminImage |
| 04-data-flows.md | Canonical lock-order documentation | Existing principles plus Catalog orders | Catalog Product |

## 2. Tests per AC

Test design: `.delivery/123-catalog-product-layering-cleanup/test-design.json`.

| AC | Unit / component (file: case) | E2E | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | Existing Catalog Product service specs: application-result boundary and behavior | — | — | — |
| AC02 | Offering and Product service specs: prices and stock remain correct | — | — | — |
| AC03 | `scripts/check-conventions.spec.ts`: util suffix rejected | — | — | — |
| AC04 | Offering/Admin specs: publishability cases remain unchanged | — | — | — |
| AC05 | Offering input spec: conversion combinations | — | — | — |
| AC06 | Offering input spec: renamed file resolves | — | — | — |
| AC07 | Offering mapper spec: Bespoke response unchanged | — | — | — |
| AC08 | `admin-product.service-lifecycle.spec.ts`: variant lock precedes sale-price check; Admin Product/Image lock-order assertions and convention/boundary checks | — | — | — |

## 3. Test data

Real API off; no test data.

## 4. Shared-environment writes

None.

## 5. External requests

None.

## 6. Test evidence map

`.delivery/123-catalog-product-layering-cleanup/evidence-map.json`: TC entries map to AC01-AC08; convention/boundary/OpenAPI checks map to AC03/AC01-AC08.

## 7. User-requested gate remediation

| Request | Files / environment | Verification |
| --- | --- | --- |
| Format all five files reported by `script:format`, including local settings. | `.claude/rules/module-architecture.md`, `.claude/settings.local.json`, `.vscode/settings.json`, `docs/canonical/conventions/module-architecture-conventions.md`, `README.md` | `npm run format:check` |
| Apply committed migrations to the confirmed local `*_test` database only; do not seed or generate Prisma Client. | `prisma/schema/identity.prisma`, `prisma/migrations/20261210100000_staff_invitations/migration.sql`; local test database | `npx prisma migrate status --config prisma7.config.ts`, `npx prisma migrate deploy --config prisma7.config.ts`, then the full `script:migrate-drift` verification step |
