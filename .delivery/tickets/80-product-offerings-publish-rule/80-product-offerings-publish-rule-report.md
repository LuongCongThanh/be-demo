# 80-product-offerings-publish-rule: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [80-product-offerings-publish-rule](../../../docs/supporting/plan/tasks/todo/80-product-offerings-publish-rule.md) — Phương thức bán Hàng có sẵn và May đo: điều kiện đăng bán và danh sách Storefront |
| Code | `feature/80-product-offerings-publish-rule` — commits: `git log --oneline --grep "(80)"` |
| Date | 2026-12-18 |
| Mode | full (slices S1, S2, S3; AC12 tách PR sau) |
| Results | unit 1197/1197 (toàn repo) · e2e 124/126, 2 skip có sẵn (8 spec của ticket) · real API — |

## 1. Summary

AC01–AC11, AC13, AC14 đạt: hai Phương thức bán và Giá từ, cân nặng và màu ảnh nullable, migration giữ trạng thái, luật BR-CAT-20/28/29 ở mọi thao tác (kể cả xoá ảnh, Q12), script rà soát ảnh, OpenAPI sinh lại. AC12 (danh sách/tìm kiếm Storefront gồm Sản phẩm chỉ May đo) tách sang PR sau theo yêu cầu của user (2026-12-18); mục danh sách Storefront hiện trả khối `readyToWear` với giá và `inStock` là `null`.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Hai Phương thức bán, Giá từ > 0 | `test/admin/catalog/products.e2e-spec.ts`, TC-OFFER-001 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC01/` |
| AC02 | BR-CAT-20 ở mọi thao tác | `test/admin/catalog/products.e2e-spec.ts`, TC-OFFER-005 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC02/` |
| AC03 | Lưu Nháp tối thiểu, luôn ≥ 1 Phương thức bán | `test/admin/catalog/products.e2e-spec.ts`, TC-OFFER-006 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC03/` |
| AC04 | Cân nặng nullable | `test/admin/catalog/products.e2e-spec.ts`, TC-OFFER-002 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC04/` |
| AC05 | ≥ 3 ảnh khi sang `active`; chặn xoá ảnh (Q12) | `test/admin/catalog/products.e2e-spec.ts`, `test/admin/catalog/product-images.e2e-spec.ts`, TC-OFFER-007 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC05/` |
| AC06 | Giữ ảnh cũ khi archive/mở bán lại | `test/admin/catalog/products.e2e-spec.ts`, TC-OFFER-008 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC06/` |
| AC07 | Script rà soát < 3 ảnh | `test/system/catalog/product-image-audit.e2e-spec.ts`, TC-OFFER-009 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC07/` |
| AC08 | Ảnh không màu, ảnh chính nhóm chung | `test/admin/catalog/product-images.e2e-spec.ts`, TC-OFFER-003 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC08/` |
| AC09 | "Hết hàng" chỉ xét Hàng có sẵn | `test/storefront/catalog/products.e2e-spec.ts`, TC-OFFER-004 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC09/` |
| AC10 | Migration bật Hàng có sẵn, giữ trạng thái | `test/system/catalog/product-offerings-migration.e2e-spec.ts`, TC-OFFER-012 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC10/` |
| AC11 | Khối `readyToWear`, `bespoke`; `variants: []` | `test/admin/catalog/products.e2e-spec.ts`, TC-OFFER-001 | DB test local | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/e2e/AC11/` |
| AC13 | OpenAPI sinh lại | gate `script:swagger` | — | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/` (verify logs) |
| AC14 | lint, typecheck, test, e2e, migrate diff | gate verify | — | ✅ | `.delivery/evidence/80-product-offerings-publish-rule/` (verify logs) |

Evidence index: `.delivery/evidence/80-product-offerings-publish-rule/INDEX.md`. Look first: AC02, AC05.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | medium | `11-database.md`, ADR 0019, `catalog/README.md` | Tài liệu chưa theo schema mới | AGENTS.md docs | fixed |
| S2 | medium | `prisma-product-image.repository.ts` | Khoá dòng `products` ở adapter ảnh | module-architecture: lock ở adapter chủ bảng | fixed: `ProductRepository.lockProduct` |
| S3 | medium | 5 spec + 1 e2e | Tên test không bắt đầu bằng mã luật | testing/strategy §Tên test | fixed |
| S4 | low | service, mapper | Phụ thuộc DTO của `admin/` | module-architecture | fixed: `models/product-offering-input.rules.ts` |
| S5 | low | e2e products | Ảnh tạo tay thay fixture | testing/strategy §Dữ liệu | fixed |
| S6 | low | storefront e2e | Assertion ảnh theo màu viết lại | không nới assertion | fixed: thêm assert 3 ảnh chung |
| S7 | low | migration, script, service | UPDATE trùng DEFAULT; `MIN_IMAGES` lặp; service 171 dòng | smells | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `admin-product-variant.service.ts` `updateVariant` | PATCH Biến thể `status: ARCHIVED` bỏ qua BR-CAT-20 | AC02 "gọi API trực tiếp cũng từ chối" | fixed + e2e TC-OFFER-005 |
| P2 | possibly wrong | `admin-product.service.ts` | Sửa Sản phẩm `active` cũ thiếu điều kiện bị 400 dù không làm mất gì | Q7, BR-CAT-20.5 | fixed: chỉ chặn khi làm mất điều kiện |
| P3 | missing | `package.json` | Chưa có script npm | Q4 | fixed: `npm run audit:product-images` |
| P4 | possibly wrong | danh sách Storefront | Mục danh sách trả giá/`inStock` `null`; chỉ May đo vắng | AC12 (tách) | reported: PR sau |
| P5 | missing test | race, checkout | Chưa có e2e hai request song song; checkout khi cân nặng null chỉ có unit | AC02, AC04 | reported |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01, AC11 | TC-OFFER-001, mapper spec | yes | — |
| AC02 | TC-OFFER-005 (7 e2e), rules spec | yes | race chưa có e2e (P5) |
| AC03 | TC-OFFER-006 | yes | — |
| AC04 | TC-OFFER-002, purchasable repository spec | partly | checkout e2e chưa có (P5) |
| AC05, AC06 | TC-OFFER-007, TC-OFFER-008 | yes | — |
| AC07 | TC-OFFER-009, script spec | yes | — |
| AC08, AC09, AC10 | TC-OFFER-003, 004, 012 | yes | — |
| AC13, AC14 | gate review-r1 | yes | — |

### 4.4 Scope

`check-scope`: ok. Review: 1 vòng sửa, gate `review-r1` xanh. File dùng chung `test/support/catalog-fixtures.ts` (G1 duyệt): thêm `publishable`, `draftProduct()`, `productImages()`, chữ ký cũ giữ; e2e cart, cart-merge, checkout chạy xanh.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-18 | Giao S1+S2 trong PR đầu; AC12 tách PR sau | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | AC12 chưa làm: Sản phẩm chỉ May đo chưa có trong danh sách/tìm kiếm Storefront; mục danh sách trả giá/`inStock` `null` | medium | PR sau của ticket 80 |
| 2 | Trước deploy: chạy `npx tsx scripts/product-image-audit.ts` trên DB thật, bổ sung ảnh (BR-CAT-29.4) | medium | chủ dự án |
| 3 | Một assertion ở `test/storefront/catalog/products.e2e-spec.ts` (ảnh theo màu) viết lại vì Sản phẩm đăng bán nay có 3 ảnh chung; đã thêm assert 3 ảnh chung | low | — |
| 4 | Chưa có e2e hai request song song và e2e checkout khi cân nặng null (P5) | low | follow-up |
| 5 | `check-staged` đỏ vì 2 `it.skip` có sẵn ở `test/storefront/cart/cart.e2e-spec.ts` (task 70, 72); user cho commit, 2026-12-18 | low | task 70, 72 |

## 6. Data left on shared environments

Không có.

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
npx vitest run src/modules/catalog scripts/product-image-audit.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/products.e2e-spec.ts test/admin/catalog/product-images.e2e-spec.ts test/storefront/catalog/products.e2e-spec.ts test/storefront/cart/cart.e2e-spec.ts test/storefront/cart/cart-merge.e2e-spec.ts test/storefront/checkout/checkout.e2e-spec.ts test/system/catalog/product-image-audit.e2e-spec.ts test/system/catalog/product-offerings-migration.e2e-spec.ts
```
