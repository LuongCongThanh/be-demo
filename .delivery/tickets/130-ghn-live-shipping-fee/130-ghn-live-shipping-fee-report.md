# 130-ghn-live-shipping-fee: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [130](../../../docs/supporting/plan/tasks/done/130-ghn-live-shipping-fee.md) — Phí ship GHN thời gian thực |
| Code | `feature/130-ghn-live-shipping-fee` — commits: `git log --oneline --grep "(130)"` |
| Date | 2026-12-28 |
| Mode | full (slices S1, S2) |
| Results | unit 1435/1435 · e2e 765/765 (1 skip có sẵn) · real API 0/0 (không chạy) |

## 1. Summary

Cả 4 AC đạt với GHN giả. Tính thử và đặt đơn hỏi phí GHN theo ID phường và cân nặng × số lượng. Không có phí của GHN thì dùng Phí ship dự phòng, và đơn có Cờ `shipping_fee_fallback` trong cùng giao dịch. Đơn đạt Ngưỡng miễn phí ship không hỏi GHN. Đặt đơn hỏi lại GHN trước khi mở giao dịch; phí khác Tính thử thì 409. GHN thật chưa được gọi (mục 5).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Phí GHN theo ID phường, cân nặng, kích thước gói | `checkout-shipping-fee.e2e-spec.ts:100` TC-SHP-041; `ghn-http.client.spec.ts`, `shipping-fee.service.spec.ts`, `env.validation.spec.ts` | GHN giả, phường 26740 đã ánh xạ | ✅ | `.delivery/evidence/130-ghn-live-shipping-fee/e2e/AC01/` |
| AC02 | Phí dự phòng và Cờ | `checkout-shipping-fee.e2e-spec.ts:123` TC-SHP-042; `shipping-fee.service.spec.ts`, `checkout.spec.ts` | GHN lỗi, từ chối, phường chưa ánh xạ | ✅ | `.delivery/evidence/130-ghn-live-shipping-fee/e2e/AC02/` |
| AC03 | Miễn phí ship theo ngưỡng | `checkout-shipping-fee.e2e-spec.ts:139` TC-SHP-043; `checkout-pricing.spec.ts`, `checkout.spec.ts` | 499.999, 500.000, 500.001 | ✅ | `.delivery/evidence/130-ghn-live-shipping-fee/e2e/AC03/` |
| AC04 | Đặt đơn khớp Tính thử | `checkout-shipping-fee.e2e-spec.ts:149` TC-SHP-044, `checkout-shipping-fee.e2e-spec.ts:160` TC-SHP-045; `checkout.spec.ts` | GHN đổi phí, GHN lỗi lúc đặt | ✅ | `.delivery/evidence/130-ghn-live-shipping-fee/e2e/AC04/` |

Evidence index: `.delivery/evidence/130-ghn-live-shipping-fee/INDEX.md`. Look first: `src/modules/checkout/services/place-cod-order.service.ts` và `test/storefront/checkout/checkout-shipping-fee.e2e-spec.ts`.

### Verification

Gate: `.delivery/130-ghn-live-shipping-fee/logs/gate/verify/summary.md` (GATE GREEN), `.delivery/130-ghn-live-shipping-fee/verification.json`. Ngoài gate: `npm test`, toàn bộ e2e và `e2e:contract-report -- --strict` xanh; `openapi:write` không đổi `openapi.json`.

- E2E và `migrate-drift` chạy trên PostgreSQL 18 và Redis tạm trong container, migrate và seed từ đầu như CI. DB test cài sẵn trên máy thiếu 3 migration cũ (kể cả của 129) nên `migrate-drift` trên DB đó đỏ; ticket này không đổi schema.
- Real API: không chạy (sandbox cần token của chủ dự án).

## 3. External requests

Không có.

## 4. Code review

How it ran (`check-report` needs every row; one line each):

| | |
| --- | --- |
| Base | `HEAD` 2a0d07db (chưa commit code của ticket) |
| Diffs | `review-standards.diff` 46 file / 1450 dòng; `review-spec.diff` 14 file / 639 dòng |
| Mode | main: hai lượt trong phiên chính, cùng ngữ cảnh với người viết code (phiên không được tạo worker) |
| Standards sources | `CONTRIBUTING.md`, `docs/canonical/conventions/`, `docs/canonical/testing/`, `docs/agents/code-review.md`, `.claude/rules/` |
| Spec inputs | spec, plan, ticket, BR-SHP-01..03, BR-ORD-07, ADR 0013, `openapi.json`, `check-ac-trace`; `userRequested` rỗng |
| Mechanical checks | check-verification, check-state, check-test-design, check-ac-trace, check-scope OK; cap:boundaries GREEN |
| Rounds | 1: S1, S2, P1; gate `review-r1` GREEN |

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | medium | `08-operations.md:45`, `08-operations.md:70` | thiếu khoá log `shipping_fee_fallback` và việc phải đồng bộ phường trước khi có phí GHN | code-review §4 G, I | fixed |
| S2 | nit | `place-cod-order.service.ts:34` | dòng chú thích quá dài | coding conventions | fixed |
| S3 | nit | `ghn-http.client.ts:158` | thiếu token thì mỗi Tính thử ghi một log lỗi | code-review §4 G | reported: hành vi có sẵn, production có token |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `checkout.spec.ts:400` | chưa có test Tính thử hết hạn không hỏi GHN | AC04, plan §2 | fixed |
| P2 | possibly wrong | `ghn-http.client.ts:75` | gói từ 20 kg: GHN có thể đòi kích thước từng món | AC01 | reported: GHN từ chối thì phí dự phòng và Cờ |
| P3 | possibly wrong | `place-cod-order.service.ts:63` | 409 không kèm Tính thử mới trong body | AC04, Q8 | reported: client Tính thử lại, schema giữ nguyên |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `checkout-shipping-fee.e2e-spec.ts:100` TC-SHP-041; `ghn-http.client.spec.ts:126` | yes với GHN giả | body đúng tài liệu GHN, kích thước cấu hình, hạn chờ riêng |
| AC02 | `checkout-shipping-fee.e2e-spec.ts:123` TC-SHP-042 | yes | ba nguyên nhân, đúng một Cờ, gửi lại không thêm |
| AC03 | `checkout-shipping-fee.e2e-spec.ts:139` TC-SHP-043; `checkout-pricing.spec.ts:20` | yes | ngưỡng tính sau Voucher |
| AC04 | `checkout-shipping-fee.e2e-spec.ts:149` TC-SHP-044, `checkout-shipping-fee.e2e-spec.ts:160` TC-SHP-045 | yes | không có đơn, tồn không đổi |

### 4.4 Scope

`check-scope`: SCOPE OK. File dùng chung: `create-test-app.ts` (GHN giả là mặc định, spec không gọi GHN thật), `env.validation.ts` (hai biến tuỳ chọn). 14 spec e2e khác chỉ đổi phần dọn Cờ hoặc lọc Cờ phí dự phòng. `.env.example`: bỏ khối GHN "[PLANNED]" lặp, vì URL sai của nó đè URL đúng. ADR 0013 thành `done`.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

### 4.6 Review gaps

Không có gap nào.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Chưa gọi GHN sandbox: body và `data.total` làm theo tài liệu GHN đọc ngày 2026-12-28 | medium | nghiệm thu sandbox |
| 2 | Chưa chạy `npm run ghn:sync-wards` thì mọi đơn dùng phí dự phòng và có Cờ | medium | vận hành |
| 3 | `GHN_PACKAGE_SIZE_CM` mặc định `25x20x8` là số ví dụ; thay bằng số đo hộp thật trước go-live (BR-SHP-01) | medium | chủ shop |
| 4 | GHN chậm thì Tính thử chờ tới 3 giây, vượt mục tiêu P95 800 ms | low | đo ở staging |
| 5 | `.env` tạo từ mẫu cũ có `GHN_API_URL` kết thúc bằng `/shiip/public-api`: đường dẫn bị lặp, mọi lời gọi GHN lỗi | medium | người phát triển sửa `.env` |
| 6 | Chưa có màn gỡ Cờ | low | Ticket 33 |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| Không có (chỉ container tạm) | 2026-12-28 | — | — |

## 7. Re-run

```bash
npx vitest run --project app src/modules/fulfillment src/modules/checkout src/config
npx vitest run --config ./vitest.config.e2e.ts test/storefront/checkout/checkout-shipping-fee.e2e-spec.ts
```
