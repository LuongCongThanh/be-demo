# 124-traceability-pass-check: Plan

Spec: [124-traceability-pass-check-spec.md](124-traceability-pass-check-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC04, AC05 | `scripts/check-traceability.ts`, `package.json`, `docs/canonical/testing/traceability.md`, `docs/canonical/testing/strategy.md`, test bị đổi tên (AC04) | `scripts/check-traceability.spec.ts` | — | — |

Đóng Ticket (phase 6): `docs/supporting/plan/README.md`, `docs/supporting/plan/tasks/done/124-traceability-pass-check.md`, link tới Ticket ở `tasks/done/83-suits.md` nếu có.

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `scripts/check-traceability.ts` (mới) | `checkTraceability(root)` trả danh sách lỗi `L<dòng> <mã>: <lỗi> <file>`; hàm thuần đọc bảng, nhóm bằng chứng, tên test (spec §4, Q1, Q5); chạy trực tiếp thì in lỗi và `exit 1` như `check-conventions.ts` | Lỗi tiếng Anh như `check-conventions.ts` | Không có ô PASS → xanh |
| AC02 | `scripts/check-traceability.spec.ts` (mới) | Fixture thư mục tạm như `check-conventions.spec.ts` | — | — |
| AC03 | `package.json` | `conventions:check`: `tsx scripts/check-conventions.ts && tsx scripts/check-traceability.ts`; không đổi `APP_SCRIPT` | — | — |
| AC04 | `docs/canonical/testing/traceability.md`; test được đổi tên trong số: `src/modules/catalog/product/models/product-offering.rules.spec.ts`, `test/admin/catalog/suits.e2e-spec.ts`, `test/admin/catalog/product-images.e2e-spec.ts`, `test/admin/catalog/products.e2e-spec.ts`, `test/system/catalog/product-image-audit.e2e-spec.ts`, `test/admin/user-profile/admin-staff.e2e-spec.ts`, `test/shared/auth/auth-set-password.e2e-spec.ts` | Theo Q4: chỉ đổi tên chuỗi `it(...)`, không đổi assertion; phần không có test đúng kịch bản → `Not assessed`. `traceability.md` §Ghi PASS và `strategy.md` §Tên test thêm một câu: `npm run conventions:check` kiểm luật này | — | — |
| AC05 | — | Chạy `conventions:check`, `test:scripts`, `lint`, `typecheck`; e2e của các spec bị đổi tên | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `package.json` (`conventions:check`) | Ticket đòi nối vào lệnh này | `check-conventions.ts` chạy trước, như cũ | job `lint` của `ci.yml`, gate `script:conventions` |

## 2. Tests per AC

Test design: `.delivery/124-traceability-pass-check/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `scripts/check-traceability.spec.ts`: TC-TRACE-001 ô hợp lệ xanh; TC-TRACE-006 mã con `BR-CAT-26.4` tính cho `BR-CAT-26`, `BR-CAT-20` không tính cho `BR-CAT-2`; TC-TRACE-007 danh sách mã `BR-CAT-20.3, 25.1:` (Q1); TC-TRACE-008 PASS không bằng chứng (Q5); review r1: TC-TRACE-010 `.skip`/`.todo`/comment không tính, TC-TRACE-011 `.each` có `)` trong dữ liệu và tagged template, TC-TRACE-012 thiếu bảng `Mã`/`Test` là lỗi | — | — | — |
| AC02 | `scripts/check-traceability.spec.ts`: TC-TRACE-002 file không tồn tại; TC-TRACE-003 file không có test mang mã; TC-TRACE-004 dòng nhiều mã, mã thứ hai khớp; TC-TRACE-005 ô có `PASS` và `Not assessed (test/x.e2e-spec.ts …)` chỉ kiểm phần PASS | — | — | — |
| AC03 | `npm run conventions:check` chạy script (gate `script:conventions`); TC-TRACE-009 lỗi in ra và exit khác 0 khi chạy file | — | — | — |
| AC04 | `npm run conventions:check` xanh trên bảng thật; e2e của spec bị đổi tên chạy xanh | — | — | — |
| AC05 | Gate verify: `lint`, `typecheck`, `script:conventions`, `script:tooling-tests` | — | — | — |

## 3. Test data (capability `real-api`)

Không dùng.

## 4. Shared-environment writes (approved at G1)

Không có.

## 5. External requests

Không có.

Review r1: S1, S2 (Standards) và F1, F2 (Spec) sửa với test hồi quy TC-TRACE-010..012; bỏ ghi chú `Not assessed` ở dòng BR-CAT-29.1, 29.2.

## 6. Test → evidence map

`.delivery/124-traceability-pass-check/evidence-map.json`: spec của script → AC01, AC02; `step:script:conventions` → AC03, AC04; `step:typecheck` → AC05.
