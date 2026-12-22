# 88-inventory-reservation-rows: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [88-inventory-reservation-rows](../../../docs/supporting/plan/tasks/todo/88-inventory-reservation-rows.md) — Giữ hàng bằng bản ghi `inventory_reservations`, bỏ bộ đếm `reserved_quantity` |
| Code | `feature/88-inventory-reservation-rows` — commits: `git log --oneline --grep "(88)"` |
| Date | 2026-12-22 |
| Mode | full (slices S1–S2) |
| Results | unit 286/286 · e2e 134/134 · real API — |

## 1. Summary

AC01–AC09 đạt, không AC nào bị chặn. Giữ hàng nay là bản ghi `inventory_reservations` (partial UK, CHECK, FK RESTRICT); Số lượng bán được = tồn − tổng Giữ hàng `ACTIVE` còn hạn (`expires_at > clock_timestamp()`), cột bộ đếm đã bỏ. `reserve`, `convertReservations`, `releaseReservations` đổi trạng thái có điều kiện, chạy đúng khi tranh chấp. Theo quyết định của người dùng (Q10), `PrismaService` ép phiên DB `TimeZone=UTC`; mọi e2e chạy trên DB test `TimeZone=Asia/Bangkok` mà không ép UTC qua URL. Response API và `openapi.json` không đổi.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `inventory_reservations`, ràng buộc, bỏ cột bộ đếm | `inventory-reservation.e2e-spec.ts:51` TC-RSV-001, `:65` TC-RSV-002; `migrate-drift` | nestjs_demo_test | ✅ | `evidence/88-inventory-reservation-rows/e2e/AC01/` |
| AC02 | Số lượng bán được chỉ trừ Giữ hàng `ACTIVE` còn hạn | `inventory-reservation.e2e-spec.ts:77` TC-RSV-003; `inventory.service.spec.ts` (bảng) | nestjs_demo_test (Asia/Bangkok) | ✅ | `…/e2e/AC02/` |
| AC03 | `reserve` khoá tăng dần, thiếu hàng → `ConflictError` + rollback | `inventory-reservation.e2e-spec.ts:98` TC-RSV-007, `inventory-reservation-race.e2e-spec.ts:54` TC-RSV-008; `inventory.service.spec.ts` | nestjs_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | `convertReservations` all-or-nothing, thắng thì trừ kho + `SALE` | `inventory-reservation.e2e-spec.ts:134` TC-RSV-010, `:179` TC-RSV-009 | nestjs_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | `releaseReservations` có điều kiện, ghi `resolved_at` | `inventory-reservation-race.e2e-spec.ts:70` TC-RSV-011, `inventory-reservation.e2e-spec.ts:209` TC-RSV-012 | nestjs_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | `reservedQuantity` detail/list/`availableBelow` tính từ bản ghi | `inventory.e2e-spec.ts:192` TC-RSV-004, `inventory-list.e2e-spec.ts:151` TC-RSV-005; `admin-inventory.service.spec.ts`, `inventory-overview.service.spec.ts` | nestjs_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | Checkout COD như cũ, response không đổi | `checkout.e2e-spec.ts:128` TC-RSV-006; `checkout.spec.ts` | nestjs_demo_test | ✅ | `…/e2e/AC07/` |
| AC08 | Seed, fixture, Kiểm kê không còn đọc bộ đếm | `stock-count-confirm-race.e2e-spec.ts:84` TC-RSV-013; `product.service.spec.ts` | nestjs_demo_test | ✅ | `…/e2e/AC08/` |
| AC09 | Tài liệu ADR 0003, data-flows, module, 11-database; OpenAPI không diff | `step:script:conventions`, `step:script:swagger` | — | ✅ | `…/logs/verify-summary.md` |

Evidence index: `evidence/88-inventory-reservation-rows/INDEX.md` (15 dòng, 0 FAIL). Look first: `e2e/AC02/` (hạn so với `clock_timestamp()` trên DB Asia/Bangkok) và `e2e/AC03/`, `e2e/AC05/` (tranh chấp).

### Verification

Gate: `.delivery/88-inventory-reservation-rows/logs/gate/verify/summary.md`, `.delivery/88-inventory-reservation-rows/verification.json` — 13 bước GREEN (lint, typecheck, tests, e2e 8 spec, boundaries, conventions, boundaries-config, swagger, secrets, format, migrate-drift, scope, ac-trace); `check-verification` → VERIFICATION OK. Không bỏ bước tuỳ chọn nào; không có ngoại lệ chấp nhận.

- DB test ở máy: `SHOW TimeZone` phiên mặc định = `Asia/Bangkok`, phiên có `options` của `PrismaService` = `UTC`. Gate S1, final, verify và JSON e2e đều chạy qua wrapper khoá DB chung, `.env.test` không có `options` trong `DATABASE_URL`.
- `evidence-map.json` đổi khoá sang tiêu đề test đầy đủ (khoá mã TC ở cuối tiêu đề không khớp `collect-evidence`); AC09 map đúng chiều `step:… → AC09`.
- Không sửa hay bỏ assertion cũ nào.
- Review vòng 1 (tên test theo mã luật, `created_at`/`updated_at`, sửa migration tại chỗ): reset DB test, gate `review-r1` và verify chạy lại GREEN, `evidence-map.json` theo tên mới, VERIFICATION OK.

## 3. External requests

None.

## 4. Code review

Mode `parallel`: hai worker mới, Standards đọc `review-standards.diff`, Spec đọc `review-spec.diff` + `review-test-titles.txt`; fixed point `HEAD`. Một vòng sửa (review-r1): gate `review-r1` và verify lại xanh.

Repair sau rebase lên `dev` (conflict chỉ ở `retro-queue.md`): S1, final, verify xanh, e2e 134/134 (thêm TC-MKT-011 của 112). Patch-id diff code, test, docs trùng bản đã review nên không review lại.
S2: TC-RSV-008 thêm mã BR-INV-02.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | minor | 7 file test (tên test mới/sửa) | Tên bắt đầu bằng `Ticket 88 ACxx` hoặc không mã | strategy.md:61 | fixed: mã luật (BR-INV-…, BR-ORD-07) hoặc `ADR 0003` cho test cơ chế |
| S2 | minor | inventory.service.spec.ts:23-25 | Port giả bằng `vi.fn()` | strategy.md:43 | reported: fake có sẵn, nên tách Ticket |
| S3 | minor | schema.prisma, migration.sql | Bảng thiếu `created_at`, `updated_at` | 11-database.md:135 | fixed: thêm hai cột, UPDATE thô set `updated_at`, §4.5 |
| S4 | smell | schema.prisma:349 | `uuid()` v4 thay v7 | 11-database.md:131 | reported: pre-existing |
| S5 | minor | migration.sql:8-12 | Xoá cột cùng release | 08-operations.md:130 | reported: chưa có production |
| S6 | smell | model, service, fixture | Lặp danh sách trạng thái | code-quality-conventions.md:10 | fixed: một nguồn ở model |
| S7, S8 | smell | prisma-inventory.repository.ts | ~186 dòng; `resolvedAt` của release dùng giờ app | module-architecture:136 | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | prisma-inventory.repository.ts (convert) | Convert lần hai của đơn đã thắng trả `false` như thua | AC04, Q8 | reported: caller khoá Order (04-data-flows §3), ghi cho Ticket 29 |
| P2 | possibly wrong | prisma-inventory.repository.ts (CTE `live`) | Đếm Biến thể trong Giữ hàng, không đếm order_items | AC04 | reported: inventory không đọc order_items |
| P3 | missing | inventory.service.spec.ts:187 | Khoá tăng dần chỉ kiểm qua tham số | AC03 | reported |
| P4 | missing | prisma.service.ts | Q10 không có test hồi quy | Q10 | reported (mục 5 #2, #3) |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-RSV-001, 002 | yes | IX, enum, bỏ cột: migration + migrate-drift |
| AC02 | TC-RSV-003, inventory.service.spec | yes | DB thật, `clock_timestamp()` |
| AC03 | TC-RSV-007, 008, inventory.service.spec | yes | race: đúng một thắng |
| AC04 | TC-RSV-009, 010 | yes | |
| AC05 | TC-RSV-011, 012 | yes | race convert/expire |
| AC06 | TC-RSV-004, 005 | yes | detail, adjust, list |
| AC07 | TC-RSV-006, checkout.spec fingerprint | yes | swagger GREEN |
| AC08 | TC-RSV-013 + grep | yes | |
| AC09 | step:script:conventions, step:script:swagger | yes | docs đọc tay |

### 4.4 Scope

`check-scope`: GREEN. File chung: `src/infrastructure/database/prisma.service.ts` (Q10, yêu cầu người dùng), `test/support/cod-order-fixtures.ts`, `docs/canonical/architecture/modules/ordering.md` (Q3). Không có file ngoài plan.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-22 | Ép phiên DB `TimeZone=UTC` trong `PrismaService` (Q10) | `src/infrastructure/database/prisma.service.ts` | TC-RSV-003, 004, 005, 009, 010, 012 chạy trên DB Asia/Bangkok |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Q6: BR-INV-02 không có property-based test (`fast-check` chưa có, cần duyệt dependency); thay bằng unit dạng bảng trong `inventory.service.spec.ts` | LOW | người dùng (nếu muốn thêm `fast-check`) |
| 2 | Không có unit test cho `PrismaService`: test chỉ lặp lại literal `options`. CI dùng postgres UTC nên bỏ `options` sẽ không đỏ ở CI, chỉ đỏ khi chạy e2e trên DB khác UTC | LOW | reviewer |
| 3 | `pg` gộp `parse(DATABASE_URL)` đè lên config: URL có tham số `options=` sẽ thay `-c TimeZone=UTC` | LOW | ops (không đặt `options` trong URL) |
| 4 | `prisma/seed.ts`, `scripts/category-leaf-audit.ts`, `scripts/product-image-audit.ts` tạo `PrismaPg` riêng, không ép UTC; hiện không ghi/so hạn Giữ hàng nên không ảnh hưởng | LOW | — |
| 5 | adapter-pg ghi giờ không offset và đọc thì thay offset bằng `+00:00`: trên DB không UTC, dữ liệu ghi trước Q10 nay đọc ra sớm hơn (Asia/Bangkok: 7h). Ảnh hưởng DB dev `nestjs_demo` nếu đặt TimeZone khác UTC; không chạm DB dev | MEDIUM | người dùng |
| 6 | Mọi phiên app nay ở UTC; `src/` không có SQL `::date`, `date_trunc`, `AT TIME ZONE`, mọi cột `DateTime` là `Timestamptz`, nên không đổi kết quả | LOW | — |

## 6. Data left on shared environments

None — chỉ DB test cục bộ `nestjs_demo_test`; fixture tự dọn, wrapper `migrate deploy` (hoặc `reset` khi migration sửa tại chỗ) + seed (người dùng cho phép 2026-12-22).

## 7. Re-run

```bash
# qua wrapper khoá DB test chung (tự nạp .env.test, chỉ cho DB *_test)
bash with-e2e-db.sh E:/my-doc/project/FT/test/be-demo-wt-88 \
  dt slice-gate --key 88-inventory-reservation-rows --label verify --trace \
  --specs test/system/inventory-reservation.e2e-spec.ts,test/system/inventory-reservation-race.e2e-spec.ts,test/admin/inventory/inventory.e2e-spec.ts,test/admin/inventory/inventory-list.e2e-spec.ts,test/system/stock-count-confirm-race.e2e-spec.ts,test/admin/catalog/products.e2e-spec.ts,test/storefront/checkout/checkout.e2e-spec.ts,test/storefront/cart/cart.e2e-spec.ts
bash with-e2e-db.sh E:/my-doc/project/FT/test/be-demo-wt-88 \
  npx vitest run --config ./vitest.config.e2e.ts <8 spec trên> --reporter=json --outputFile=.delivery/88-inventory-reservation-rows/logs/e2e.json
dt collect-evidence --key 88-inventory-reservation-rows --results .delivery/88-inventory-reservation-rows/logs/e2e.json
dt check-verification --key 88-inventory-reservation-rows
```
