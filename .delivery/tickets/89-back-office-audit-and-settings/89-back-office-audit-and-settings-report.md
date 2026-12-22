# 89-back-office-audit-and-settings: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [89-back-office-audit-and-settings](../../../docs/supporting/plan/tasks/todo/89-back-office-audit-and-settings.md) — Audit back-office, Cấu hình vận hành và lịch sử thay đổi |
| Code | `feature/89-back-office-audit-and-settings` — commits: `git log --oneline --grep "(89)"` |
| Date | 2026-12-22 |
| Mode | full (slices S1–S6) |
| Results | unit 975/975 · e2e 616/618 (2 skipped sẵn có) · real API — |

## 1. Summary

AC01–AC13 đạt, không AC nào bị chặn. Mọi route ghi back-office của Catalog (Danh mục, Ngôn ngữ, Sản phẩm, Biến thể, ảnh, size, màu, Vải, Style option, Size chart, Bộ vest, Vải của Sản phẩm), Giá khuyến mãi, Voucher và Cấu hình vận hành ghi đúng một dòng `audit_logs` trong cùng transaction, `before`/`after` chỉ gồm trường đổi; yêu cầu bị từ chối không ghi, lỗi sau khi ghi rollback cả dòng audit. `audit_logs.entity_id` đổi sang `text` (migration `20261222090000_audit_log_text_entity_id`) để ghi locale và key cấu hình. Phần gộp từ Ticket 113: bảng `settings` (migration `20261222130000_settings`), `GET/PATCH /admin/settings`, `GET /admin/settings/history`, `GET /admin/audit-logs`, ba Quyền mới chỉ cho Admin. Checkout đọc ba giá trị qua Port `CheckoutSettings` (ADR 0036) thay cho hằng số; đổi cấu hình sau Tính thử làm đặt đơn `409`. OpenAPI chỉ thêm 4 operation, không operation cũ nào đổi; không có Breaking Change.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Danh mục, Ngôn ngữ ghi audit; bị từ chối không ghi; rollback | `categories.e2e-spec.ts`, `audit-log-rollback.e2e-spec.ts`, `admin-category*.service.spec.ts`, TC-AUD-001, 002, 004 | be_demo_test | ✅ | `evidence/<KEY>/e2e/AC01/` |
| AC02 | Sản phẩm, Biến thể, ảnh Sản phẩm | `products.e2e-spec.ts`, `product-images.e2e-spec.ts`, `admin-product*.service.spec.ts`, TC-AUD-005..007 | be_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | Size, màu | `admin-sizes-colors.e2e-spec.ts`, `product-option.service.spec.ts`, TC-AUD-008, 009 | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | Giá khuyến mãi | `sale-prices.e2e-spec.ts`, `admin-sale-price.service.spec.ts`, TC-AUD-010, 011 | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | Voucher | `vouchers.e2e-spec.ts`, `admin-voucher.service.spec.ts`, TC-AUD-012, 013 | be_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | `entity_id` text: locale ghi được | `categories.e2e-spec.ts`, `category-language.service.spec.ts`, TC-AUD-003 | be_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | Swagger route cũ không đổi | `step:script:swagger`; so `openapi.json` theo từng operation với `HEAD` | — | ✅ | `.delivery/<KEY>/logs/gate/verify/summary.md` |
| AC08 | Xem, sửa Cấu hình vận hành; chỉ Admin | `settings.e2e-spec.ts`, `settings.service.spec.ts`, `role-permissions.spec.ts`, TC-SET-001, 002 | be_demo_test | ✅ | `…/e2e/AC08/` |
| AC09 | Lịch sử sửa có trước/sau, người, thời điểm | `settings.e2e-spec.ts`, `settings.service.spec.ts`, TC-SET-003 | be_demo_test | ✅ | `…/e2e/AC09/` |
| AC10 | Đọc audit log, lọc; đọc không ghi | `audit-logs.e2e-spec.ts`, TC-SET-004..006 | be_demo_test | ✅ | `…/e2e/AC10/` |
| AC11 | Checkout dùng giá trị cấu hình; Tính thử cũ 409 | `checkout.e2e-spec.ts`, `checkout.spec.ts`, TC-SET-007 | be_demo_test | ✅ | `…/e2e/AC11/` |
| AC12 | Chỉ ba key; giá trị VND nguyên không âm | `settings.e2e-spec.ts`, `settings.service.spec.ts`, TC-SET-008 | be_demo_test | ✅ | `…/e2e/AC12/` |
| AC13 | Vải, Style option, Size chart, Bộ vest, Vải của Sản phẩm | `fabrics`, `style-options`, `size-charts`, `suits`, `product-fabrics` `.e2e-spec.ts` và spec service cùng tên, TC-AUD-014..019 | be_demo_test | ✅ | `…/e2e/AC13/` |

Evidence index: `evidence/<KEY>/INDEX.md` (27 dòng, 0 FAIL). Look first: `e2e/AC11/` (đổi cấu hình sau Tính thử → 409) và `e2e/AC01/tc-aud-004/` (rollback dòng audit).

### Verification

Gate: `.delivery/<KEY>/logs/gate/verify/summary.md`, `verification.json`; `check-verification` → `VERIFICATION OK`. `npm test` 107 file (975 test); `npx vitest run --config ./vitest.config.e2e.ts` 65 file đạt, 1 file skip sẵn có. `script:e2e-contract-report` chạy vì controller và DTO đổi; `script:tooling-tests` chạy vì `scripts/generate-oxlint-boundaries.ts` đổi (425/425).

Assertion chính:
- AC01: `test/admin/catalog/categories.e2e-spec.ts:742` (mỗi route một dòng, có `actor_user_id`, `request_id`); `test/system/audit-log-rollback.e2e-spec.ts:44` (lỗi sau `record` → không còn Danh mục lẫn dòng audit).
- AC06: `categories.e2e-spec.ts:791` (`entity_id = 'es'`).
- AC07: không operation hay schema cũ nào đổi; chỉ thêm 4 operation, 6 schema, 2 tag; enum `Permission` thêm 3 giá trị.
- AC08–AC10: `test/admin/administration/settings.e2e-spec.ts:46`, `:59`, `:70`; `test/admin/administration/audit-logs.e2e-spec.ts:52`, `:66`.
- AC11: `test/storefront/checkout/checkout.e2e-spec.ts:269` (Tính thử 345 000 với phí 45 000; sửa sau Tính thử → 409, không đơn, tồn giữ nguyên; Tính thử mới tạo đơn `shippingFee` 40 000). Ngưỡng miễn phí ship kiểm ở `src/modules/checkout/services/checkout.spec.ts` (Ticket 89 AC11), E2E sửa phí dự phòng thay vì ngưỡng vì cùng đường đi qua fingerprint.
- AC12: `settings.e2e-spec.ts:88`; biên −1, 0, 1, `MAX_SAFE_INTEGER`, +1 ở `src/modules/administration/settings/services/settings.service.spec.ts`.

Không có bước bỏ qua. Ngoại lệ: không.

## 3. External requests

Không có.

## 4. Code review

Mode `main`: hai lượt tuần tự trong phiên chính (không sub-agent vì người dùng chưa yêu cầu), Standards viết xong trước Spec; hai lượt chung ngữ cảnh của phiên. Base `HEAD` (de3a92d1). Báo cáo: `.delivery/<KEY>/logs/review-standards.md`, `review-spec.md`. Một vòng sửa (r1), gate `review-r1` GREEN. CI đỏ ở TC-AUD-010 (P2): Repair S4, gate GREEN.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | LOW | `admin-sale-price.service.ts:96` | `update` đọc ngoài transaction rồi ghi theo lần đọc đó (lost update có từ trước); `before` của audit theo cùng lần đọc | code-review.md §4.D | reported (pre-existing) |
| S2 | info | `product-option.service.ts:50` | Đọc size/màu trước khi sửa để có `before`; 404 do service ném | api-conventions: pre-fetch khi cần bản ghi | ok |
| S3 | — | `admin-product.controller.ts`, `product-image-docs.decorator.ts` | `@ApiOperation` và response thành công của 4 route ảnh đưa lại controller (R8 đỏ ở final gate); OpenAPI không đổi | api-rules R8 | fixed |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P2 | possibly wrong | `sale-prices.e2e-spec.ts:290` | TC-AUD-010 giả định thứ tự response tạo (CI run 50990336622) | AC04 | fixed (Repair S4) |
| P1 | missing | `products.e2e-spec.ts:887`, `admin-product.service*.spec.ts` | `product unarchive`, `variant unarchive` thành công không có test kiểm dòng audit | AC02 "Như AC01 cho Sản phẩm, Biến thể" | fixed r1 |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `categories.e2e-spec.ts:742`, `:779`; `audit-log-rollback.e2e-spec.ts:44` | yes | 8 route, presign không ghi |
| AC02 | `products.e2e-spec.ts:887`, `:913`; `product-images.e2e-spec.ts:275`; unit unarchive | yes | sau r1 |
| AC03 | `admin-sizes-colors.e2e-spec.ts:192`, `:214` | yes | |
| AC04 | `sale-prices.e2e-spec.ts:269`, `:293` | yes | |
| AC05 | `vouchers.e2e-spec.ts:196`, `:216` | yes | `usedCount` không ghi |
| AC06 | `categories.e2e-spec.ts:791` | yes | |
| AC07 | `step:script:swagger`; so OpenAPI theo operation | yes | |
| AC08 | `settings.e2e-spec.ts:46`, `:59` | yes | |
| AC09 | `settings.e2e-spec.ts:70` | yes | |
| AC10 | `audit-logs.e2e-spec.ts:52`, `:66`, `:73` | yes | |
| AC11 | `checkout.e2e-spec.ts:269`; `checkout.spec.ts` | yes | ngưỡng ở unit |
| AC12 | `settings.e2e-spec.ts:88`; `settings.service.spec.ts` | yes | |
| AC13 | e2e fabrics, style-options, size-charts, suits, product-fabrics TC-AUD-014..019 | yes | 12 route |

### 4.4 Scope

`check-scope`: SCOPE OK (planned 89 · requested 0 · shared 0). File dùng chung G1 đã duyệt: `in-memory-audit-log.ts`, `audit-changes.util.ts`, `permission.enum.ts`, `schema.prisma`; ngoài ra `api-tags.ts`, `generate-oxlint-boundaries.ts` (+ `oxlint.json` sinh lại), `app.module.ts`, `identity.prisma` theo plan AC08/AC11. Không có file ngoài plan.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | TDD không đi đủ red → green ở vài chỗ: `audit-changes.util.ts` và phần audit của Danh mục (S1) viết code trước test; ở S5, `permission.enum.ts` và `role-permissions.spec.ts` sửa cùng lúc nên không có bước đỏ thật. Test hiện có vẫn kiểm đúng hành vi | low | agent |
| 2 | E2E nào sửa `settings` phải xoá dòng ở `afterAll` (FK `updated_by` RESTRICT tới `users`; spec khác dựa vào giá trị mặc định). Ba spec hiện có đã làm; spec mới cần làm theo | low | dev |
| 3 | Mỗi Tính thử và mỗi lần đặt đơn thêm một truy vấn đọc `settings` (không cache, Q6) | low | — |
| 4 | Lượt xem dữ liệu cá nhân (CMP-07, `data_access_logs`) chưa có; ngoài phạm vi (Ticket 116) | info | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | 2026-12-22 | Chỉ chạy trên DB cục bộ `be_demo_test`; không chạm DB dev hay môi trường dùng chung | — |

## 7. Re-run

```bash
npm test
npx vitest run --config ./vitest.config.e2e.ts test/admin/administration test/admin/catalog test/admin/voucher test/storefront/checkout/checkout.e2e-spec.ts test/system/audit-log-rollback.e2e-spec.ts
npm run swagger:check
"$USERPROFILE/.agents/skills/delivering-tickets/bin/dt.exe" slice-gate --key 89-back-office-audit-and-settings --label verify --trace --specs <the ticket's E2E specs>
"$USERPROFILE/.agents/skills/delivering-tickets/bin/dt.exe" collect-evidence --key 89-back-office-audit-and-settings --results .delivery/89-back-office-audit-and-settings/logs/e2e.json
```
