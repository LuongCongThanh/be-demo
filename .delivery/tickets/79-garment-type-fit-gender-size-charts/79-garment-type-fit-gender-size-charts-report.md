# 79-garment-type-fit-gender-size-charts: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [79-garment-type-fit-gender-size-charts](../../../docs/supporting/plan/tasks/done/79-garment-type-fit-gender-size-charts.md) — Loại trang phục, Phom, luật Giới tính và Bảng số đo |
| Code | `feature/79-garment-type-fit-gender-size-charts` (PR #317) — commits: `git log --oneline --grep "(79)"` |
| Date | 2026-12-17 |
| Mode | full (slices S1, S2) |
| Results | unit 186/186 (catalog product + size-chart, sau review) · e2e 63/63 (4 spec, có TC-GARMENT-001..006, TC-SIZECHART-001..006) · real API — |

## 1. Summary

AC01–AC07 đạt. S1 (Loại trang phục, Phom, luật Giới tính và Phom khi đăng bán) nằm ở commit `ff2291b` của PR #317. S2 thêm Bảng số đo: feature `catalog/size-chart`, bảng `size_chart_values` (mm, CHECK bội 5), API Admin theo từng dòng size, API công khai `GET /products/:id/size-chart`; BR-CAT-23 ghi danh sách cột. Không có yêu cầu bên ngoài, không ghi môi trường dùng chung.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Hai cột nullable; Sản phẩm cũ giữ nguyên, hai trường trống | `test/admin/catalog/products.e2e-spec.ts`, TC-GARMENT-001 | DB test local | ✅ | `evidence/79-garment-type-fit-gender-size-charts/` (AC01) |
| AC02 | Admin tạo/sửa nhận và trả hai trường; Unisex/Trẻ em với Loại trang phục 400 | `test/admin/catalog/products.e2e-spec.ts`, TC-GARMENT-002, TC-GARMENT-003 | DB test local | ✅ | `evidence/79-garment-type-fit-gender-size-charts/` (AC02) |
| AC03 | Nháp thiếu Phom được; Phom ngoài danh sách 400; đăng bán thiếu Phom (trừ Bộ vest) 400 | `test/admin/catalog/products.e2e-spec.ts`, TC-GARMENT-004, TC-GARMENT-005 | DB test local | ✅ | `evidence/79-garment-type-fit-gender-size-charts/` (AC03) |
| AC04 | Response công khai có hai trường; OpenAPI chỉ thêm | `test/storefront/catalog/products.e2e-spec.ts`, TC-GARMENT-006 | DB test local | ✅ | `evidence/79-garment-type-fit-gender-size-charts/` (AC04) |
| AC05 | Bảng số đo theo Loại trang phục × Giới tính; cm bội 0,5; Admin sửa, Staff không; size ẩn giữ dòng | `test/admin/catalog/size-charts.e2e-spec.ts`, TC-SIZECHART-001..004 | DB test local | ✅ | `evidence/79-garment-type-fit-gender-size-charts/` (AC05) |
| AC06 | Người mua đọc Bảng số đo của Sản phẩm; không có Loại trang phục, Bộ vest hoặc Nháp → 404 | `test/storefront/catalog/size-chart.e2e-spec.ts`, TC-SIZECHART-005, TC-SIZECHART-006 | DB test local | ✅ | `evidence/79-garment-type-fit-gender-size-charts/` (AC06) |
| AC07 | Cột ghi vào BR-CAT-23; lint, typecheck, test, e2e đạt; migrate diff rỗng | gate verify: lint, typecheck, tests, e2e, swagger; `prisma migrate diff` trên DB test exit 0 | — | ✅ | `evidence/79-garment-type-fit-gender-size-charts/logs/` |

Evidence index: `evidence/79-garment-type-fit-gender-size-charts/INDEX.md`. Look first: `prisma/migrations/20261217110000_size_chart_values/migration.sql`, `src/modules/catalog/size-chart/models/size-chart.rules.ts`.

## 3. External requests

Không có.

## 4. Code review

Base `29c5819`; 1 vòng sửa, round check `review-r1` xanh (trừ R1, R2). Báo cáo đầy đủ: `.delivery/79-garment-type-fit-gender-size-charts/logs/review-{standards,spec}.md`.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | medium | `size-chart.controller.ts:17` | Route `:id` thiếu 400 (`ParseUUIDPipe`) | api-rules R8 | fixed |
| S2 | medium | `size-chart.service.spec.ts` | Tên test không bắt đầu bằng mã luật | testing/strategy §Tên test | fixed |
| S3 | medium | `11-database.md` bảng `products` | Thiếu `garment_type`, `fit` | prisma-conventions §0 | fixed |
| S4 | medium | `size-chart.controller.ts:20` | Response bỏ field thay vì chọn field | api-rules R7 | fixed: allow-list |
| S5 | medium | 2 e2e size-chart | Dữ liệu tạo tay thay factory | testing/strategy §Dữ liệu | fixed: `TestAccounts`, `CatalogFixtures` |
| S7 | low | `admin-product.service-garment.spec.ts:1` | Thứ tự import | coding style §6 | fixed |
| S11 | smell | `size-chart.service.ts:52` | Lặp điều kiện cặp có bảng | baseline | fixed: `isChartKey()` |
| S6 | low | `*.rules.ts` | Hậu tố khác `voucher-rules.ts` | coding style §1 | reported |
| S8, S9, S10 | low / judgement | `size-chart.model.ts`, param controller, `product-garment.rules.spec.ts` | Vị trí model đọc; kiểm enum ở domain thay `ParseEnumPipe` (vẫn 400); expected tính bằng biểu thức | module-architecture §3; code-quality §6; strategy §Assertion | reported |
| S12, S13 | smell | size-chart repo | Data clump `{measurement, valueMm}`; `SameValues` lặp (có sẵn) | baseline | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | out of scope | `size-chart.rules.ts:13` | Trần 1000 cm; tên test 1000.5 sai | spec §3 lỗi 400 | fixed: giữ (chặn tràn int → 500), Q8, test riêng |
| P2 | out of scope | migration `size_chart_values:39` | CHECK SUIT, gender | spec §4 | fixed: ghi vào spec §4 |
| P3 | possibly wrong | `admin-product.service.ts` unarchive | Kiểm Phom trên lần đọc khác lần ghi | Q4 | fixed: kiểm trong `transition()`; khoá dòng để ticket 80 (R4) |
| P4 | missing test | storefront size-chart | Bảng rỗng 200, ARCHIVED 404 | Q7 | fixed |
| P5 | missing test | TC-GARMENT-006 | List và slug | spec §3 | fixed |
| P6 | weak test | `products.e2e-spec.ts:291` | Không kiểm DB sau 400 | AC03 | fixed |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-GARMENT-001; unit tạo không có hai trường → null | yes | migration chỉ `ADD COLUMN` (đọc SQL) |
| AC02 | TC-GARMENT-002, TC-GARMENT-003; rules Giới tính | yes | kiểm DB không lưu |
| AC03 | TC-GARMENT-004, TC-GARMENT-005; rules Phom; unit transition | yes | kiểm DB sau 400 |
| AC04 | TC-GARMENT-006 (list, id, slug); unit `findOne` | yes | — |
| AC05 | TC-SIZECHART-001..004; rules giá trị, cột, trần | yes | — |
| AC06 | TC-SIZECHART-005, TC-SIZECHART-006 (null, SUIT, DRAFT, ARCHIVED, rỗng) | yes | — |
| AC07 | gate lint, typecheck, tests, e2e, swagger; migrate diff DB test | yes | — |

### 4.4 Scope

`check-scope`: ok (planned 27). Không có file dùng chung (`sharedPaths` trống). Thêm `test/support/catalog-fixtures.ts` (S5), đã ghi vào plan.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | Bước `format` đỏ do 4 file ngoài diff lệch sẵn trên `dev`: `.claude/rules/module-architecture.md`, `.claude/settings.local.json`, `module-architecture-conventions.md`, `README.md` | low | ngoài ticket |
| R2 | Bước `migrate-drift` của gate đọc `.env` (DB dev `nestjs_demo`, lệch sẵn); trên DB test `nestjs_demo_test` exit 0 | low | ngoài ticket |
| R3 | Trần 1000 cm cho mỗi giá trị số đo (Q8), vượt trả 400 | low | đã chốt mặc định |
| R4 | Kiểm Phom khi sang `ACTIVE` chưa có khoá dòng: hai request đồng thời vẫn có khe nhỏ | low | ticket 80 (điều kiện đăng bán chung) |

## 6. Data left on shared environments

Không có.

## 7. Re-run

```bash
npx vitest run src/modules/catalog/product src/modules/catalog/size-chart
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/products.e2e-spec.ts test/storefront/catalog/products.e2e-spec.ts test/admin/catalog/size-charts.e2e-spec.ts test/storefront/catalog/size-chart.e2e-spec.ts
```
