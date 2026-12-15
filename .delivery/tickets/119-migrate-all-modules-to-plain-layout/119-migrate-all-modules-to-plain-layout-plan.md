# 119-migrate-all-modules-to-plain-layout: Plan

Spec: [119-migrate-all-modules-to-plain-layout-spec.md](119-migrate-all-modules-to-plain-layout-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03 | `src/modules/{inventory,voucher,cart,checkout,user-profile,payment,catalog}/**`, 6 file ngoài module, `vitest.config.ts`, `oxlint.json` | toàn bộ `*.spec.ts` đã dời (TC-LAYOUT-001..004) | — (TC-LAYOUT-009 chạy npm run test:e2e, capability e2e tắt) | — |
| S2 | AC04 | `scripts/generate-oxlint-boundaries.ts`, `scripts/oxlint-boundaries/boundaries.spec.ts`, `oxlint.json` | `scripts/oxlint-boundaries/boundaries.spec.ts` (TC-LAYOUT-005, 006) | — | S1 |
| S3 | AC05, AC06 | tài liệu bước 4 (mục 1) | TC-LAYOUT-007, 008, 010, 011 | — | S1, S2 |

Mọi slice chạy ở main session nối tiếp (đổi đường dẫn hàng loạt, slice sau sửa đúng file slice trước vừa dời); một commit cho cả Ticket.

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/inventory/**`, `src/modules/voucher/**`, `src/modules/cart/**`, `src/modules/checkout/**`, `src/modules/user-profile/**`, `src/modules/payment/**`, `src/modules/catalog/**` | `git mv` theo cây của Ticket; sửa import `#src/...` và import tương đối | — | — |
| AC01 | `test/support/create-test-app.ts`, `test/admin/catalog/categories.e2e-spec.ts`, `test/shared/catalog/categories.e2e-spec.ts`, `test/system/category-leaf-race.e2e-spec.ts`, `test/system/stock-count-confirm-race.e2e-spec.ts` | sửa import sang đường dẫn mới | — | — |
| AC01 | `vitest.config.ts` | glob ngưỡng coverage `domain/**` → `models/**`, `application/**` → `services/**` (Q1) | — | — |
| AC01 | `oxlint.json` | sinh lại bằng `npm run lint:boundaries` (generator cũ tự nhận scope đã chuyển) | — | — |
| AC02 | `cart/storefront/decorators/cart-session.decorator{,.spec}.ts`, `catalog/product-option/admin/decorators/option-code.decorator.ts`, `catalog/product/api/mappers/*.mapper.ts`, `*/testing/*` | dời theo ADR 0029 và quyết định 6 | — | — |
| AC03 | `payment/data/{prisma,gateways,gateways/momo,gateways/vnpay}/`, `catalog/category/data/{prisma,translation}/`, `catalog/category/models/` | chia theo công nghệ, làm phẳng `models/` | — | — |
| AC04 | `scripts/generate-oxlint-boundaries.ts` | bỏ `LEGACY_LAYERS`, `Layers`/`layersOf`, `listPlainLayout`, `plainLayout`; lời nhắn chỉ tên mới; thêm `findLegacyFolders()` → báo lỗi, exit 1 ở cả sinh và `--check` (Q4) | — | lời nhắn lỗi nêu đường dẫn thư mục cũ |
| AC04 | `scripts/oxlint-boundaries/boundaries.spec.ts`, `oxlint.json` | probe dùng tên mới (không xoá probe nào, kể cả khi trùng nhóm "ADR 0024 folder names"); thêm probe kiểm thư mục cũ; sinh lại config | — | — |
| AC05 | `.delivery/gotchas/e2e-empty-url-env.md` | bẫy e2e local: `.env` có `FRONTEND_URL=`/`CMS_URL=` rỗng làm 27 test auth đỏ | — | — |
| AC06 | `docs/canonical/conventions/module-architecture-conventions.md`, `.claude/rules/module-architecture.md`, `.github/instructions/*` (qua `agents:sync`) | chỉ giữ tên mới; luật 7; cửa công khai `services/<b>.service.js` | — | — |
| AC06 | `docs/canonical/architecture/01-system.md`, `docs/canonical/architecture/modules/*.md`, `docs/canonical/architecture/05-auth-security.md`, `docs/canonical/architecture/12-configuration.md`, `docs/canonical/conventions/error-logging-conventions.md`, `docs/canonical/testing/strategy.md`, `docs/supporting/guides/api-crud-walkthrough.md` | đổi đường dẫn cũ sang mới | — | — |
| AC06 | `docs/canonical/architecture/modules/catalog.md`, `docs/canonical/architecture/modules/inventory.md`, `docs/canonical/architecture/modules/ordering.md`, `docs/canonical/architecture/modules/payments.md`, `docs/canonical/architecture/modules/user-profile.md`, `docs/canonical/conventions/code-quality-conventions.md`, `docs/canonical/conventions/prisma-conventions.md`, `docs/canonical/testing/quality-gates.md`, `.claude/rules/api-conventions.md`, `.claude/rules/prisma-schema.md`, `.claude/rules/error-logging.md`, `docs/canonical/conventions/api-rules.md`, `docs/supporting/plan/README.md`, `src/modules/catalog/README.md`, `docs/supporting/plan/tasks/done/17-access-admin-api.md`, `docs/supporting/reports/module/2026-12-12-category-module-report.md` (Q8: chỉ đích link) | tên thư mục chung chung còn tên cũ (Q6); thêm dòng Ticket 119 vào bảng task | — | — |
| AC06 | `docs/supporting/plan/tasks/todo/119-migrate-all-modules-to-plain-layout.md` (file Ticket), `docs/supporting/plan/tasks/todo/55-ordered-variant-locks.md`, `docs/supporting/plan/tasks/todo/88-inventory-reservation-rows.md`, ADR `0015`, `0024`, `0029` | đường dẫn mới; trạng thái triển khai (`0015` vẫn `partial`) | — | — |

Shared files (G1 approves each): `vitest.config.ts`, `scripts/generate-oxlint-boundaries.ts` là cấu hình chung; Ticket đã nêu generator, Q1 hỏi `vitest.config.ts`.

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `vitest.config.ts` | glob tên cũ khớp 0 file sau khi dời | cùng ngưỡng số | `npm test`, coverage |
| `scripts/generate-oxlint-boundaries.ts` | Ticket bước 3 | cùng 7 luật | `npm run lint`, `lint:boundaries:check`, CI |

## 2. Tests per AC

Test design: `.delivery/119-migrate-all-modules-to-plain-layout/test-design.json`. Số test gốc trên HEAD 41d0c36f: 79 file, 789 test (`logs/baseline-test.log`).

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | TC-LAYOUT-001: find dưới src/modules không còn thư mục application, domain, infrastructure, presentation; TC-LAYOUT-002: danh sách file mỗi module khớp cây của Ticket; TC-LAYOUT-009: npm run test:e2e xanh trên be_demo_test | — | — | — |
| AC02 | TC-LAYOUT-003: mọi file decorator nằm trong decorators/, mọi file mapper trong mappers/, fake test trong testing/ | — | — | — |
| AC03 | TC-LAYOUT-004: có payment/data/{prisma,gateways/momo,gateways/vnpay} và category/data/{prisma,translation}; category/models/ không còn models/, errors/, localization/ | — | — | — |
| AC04 | `scripts/oxlint-boundaries/boundaries.spec.ts`: TC-LAYOUT-005 scope có thư mục tên cũ → generator báo lỗi nêu đường dẫn, scope sạch → không lỗi; TC-LAYOUT-006 7 luật vẫn chặn/cho đúng trên tên mới | — | — | — |
| AC05 | TC-LAYOUT-007: typecheck, build, lint, lint:boundaries:check, npm test xanh; TC-LAYOUT-008: npm test = 789 test + đúng số probe mới của TC-LAYOUT-005 (không test nào mất); TC-LAYOUT-010: openapi:write rồi git diff --exit-code trên openapi.json rỗng | — | — | — |
| AC06 | TC-LAYOUT-011: grep đường dẫn cũ trong docs, .claude, .github, AGENTS.md chỉ còn ở thư mục lịch sử; npm run agents:check xanh | — | — | — |

## 3. Test data (capability `real-api`)

Off.

## 4. Shared-environment writes (approved at G1)

Không có. E2E chỉ ghi DB local `be_demo_test`.

## 5. External requests

Không có.

## 6. Test → evidence map

`.delivery/119-migrate-all-modules-to-plain-layout/evidence-map.json`: TC-LAYOUT-001..011 → AC01–AC06.
