# 124-traceability-pass-check: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [124-traceability-pass-check](../../../docs/supporting/plan/tasks/todo/124-traceability-pass-check.md) — Kiểm ô PASS của bảng traceability bằng script |
| Code | `chore/124-traceability-pass-check` — commits: `git log --oneline --grep "(124)"` |
| Date | 2026-12-21 |
| Mode | full (slice S1) |
| Results | unit 46/46 · e2e 69/69 · real API — |

## 1. Summary

Cả 5 AC đạt. `scripts/check-traceability.ts` kiểm mọi nhóm `<đường dẫn test> @ <SHA>` của ô `PASS`: file phải tồn tại và có `it`/`test` mang mã của dòng. Script chạy trong `npm run conventions:check`, nên job `lint` của CI đỏ khi vi phạm. Trên bảng hiện tại script tìm ra 5 tham chiếu sai (BR-CAT-29.1–29.4, BR-AUTH-10). Với Q1, BR-AUTH-10 thành hợp lệ. Ba test được đổi tên (chỉ tên, không đổi assertion); một tham chiếu bị bỏ khỏi ô PASS. Review r1 vá 4 phát hiện, thêm TC-TRACE-010..012.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Script kiểm file tồn tại và tên test mang mã của dòng | `scripts/check-traceability.spec.ts`: TC-TRACE-001, 006, 007, 008, 010..012 | fixture thư mục tạm | ✅ | `evidence/124-traceability-pass-check/logs/` |
| AC02 | Test cho script: hợp lệ, thiếu file, thiếu test mang mã, nhiều mã, PASS lẫn Not assessed | `scripts/check-traceability.spec.ts`: TC-TRACE-002..005 | fixture | ✅ | `evidence/124-traceability-pass-check/logs/` |
| AC03 | Nối vào `npm run conventions:check` | TC-TRACE-009 (`exit 1` và in lỗi); `step:script:conventions` | — | ✅ | `evidence/124-traceability-pass-check/e2e/AC03/tc-trace-009/` |
| AC04 | Sửa ô PASS vi phạm | `step:script:conventions` xanh trên bảng thật; 3 test đổi tên chạy xanh | DB `be_demo_test` | ✅ | `evidence/124-traceability-pass-check/logs/` |
| AC05 | `conventions:check`, `test:scripts`, `lint`, `typecheck` đạt | gate verify | — | ✅ | `.delivery/124-traceability-pass-check/logs/gate/verify/summary.md` |

Evidence index: `evidence/124-traceability-pass-check/INDEX.md`. Look first: dòng BR-CAT-29.1, 29.2 (L46) của `docs/canonical/testing/traceability.md` và 3 test đổi tên.

Sửa ở AC04, theo Q4:

| Dòng | Tham chiếu | Cách sửa | Lý do |
| --- | --- | --- | --- |
| BR-CAT-29.1, 29.2 | `src/modules/catalog/product/models/product-offering.rules.spec.ts:171` | Tên `BR-CAT-29` → `BR-CAT-29.1` | Test kiểm 0, 1, 2 ảnh bị từ chối, 3 ảnh đạt: đúng 29.1 |
| BR-CAT-29.1, 29.2 | `test/admin/catalog/product-images.e2e-spec.ts` | Bỏ khỏi nhóm PASS | Test kiểm việc xoá ảnh khi Sản phẩm `active` còn dưới 3 ảnh, không thuộc Kịch bản của dòng; không mượn mã 29.1 |
| BR-CAT-29.3 | `test/admin/catalog/products.e2e-spec.ts:819` | Tên → `BR-CAT-29.3` | Ngừng bán rồi mở bán lại giữ nguyên ảnh, ảnh vẫn được tính: đúng 29.3 |
| BR-CAT-29.4 | `test/system/catalog/product-image-audit.e2e-spec.ts:29` | Tên → `BR-CAT-29.4` | Rà soát không đổi trạng thái, không ghi: đúng phần PASS của ô |
| BR-AUTH-10 | `test/admin/user-profile/admin-staff.e2e-spec.ts:73` | Không sửa | `'US-1001 AC1, US-1201, BR-AUTH-10: …'` hợp lệ theo Q1 |

### Verification

Gate: `.delivery/124-traceability-pass-check/logs/gate/verify/summary.md`, `.delivery/124-traceability-pass-check/verification.json`. Mọi bước bắt buộc GREEN; `script:tooling-tests` chạy (vì `scripts/` đổi). `script:agents` và `script:e2e-contract-report` không áp dụng: không đổi skill hay controller/DTO. Assertion: `scripts/check-traceability.spec.ts` TC-TRACE-001..008, 010..012 (`toEqual` trên chuỗi lỗi), TC-TRACE-009 (exit code). AC03: log `script:conventions` của gate in dòng `Traceability PASS cells checked.`

## 3. External requests

Không có.

## 4. Code review

Mode `parallel`: hai worker mới, mỗi worker chỉ đọc diff của trục mình. Một vòng sửa (r1), gate `review-r1` xanh.

Sau G2: `check-staged` coi chuỗi fixture `it.skip(`/`it.todo(` của TC-TRACE-010 là test bị skip; fixture được ghép từ từng phần, assertion giữ nguyên. Hunk này do main session review lại (`main`), verify chạy lại xanh.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | MEDIUM | `scripts/check-traceability.ts` (`TEST_CALL`) | `it.skip`, `it.todo`, `it(` trong comment được tính là test | traceability.md: PASS là bằng chứng chạy | fixed, TC-TRACE-010 |
| S2 | MEDIUM | `scripts/check-traceability.ts` (`testTitles`) | `.each` có `)` trong dữ liệu hoặc tagged template không đọc được tên | — (báo sai) | fixed, TC-TRACE-011 |
| S3 | LOW | `checkTraceability` | Ô có nhiều phần PASS: một phần có bằng chứng là đủ | — | reported (Q5 xét theo ô) |
| S4 | LOW | `rows` | Ô Mã có chú thích (`US-502 (AC1)`) không bao giờ khớp | — | reported (bảng chưa có) |
| S5 | LOW | `FULL_CODE` | Một chữ hoa đứng riêng thành mã | — | reported (vô hại) |
| S6 | smell | spec | `TABLE` lặp hằng `TRACEABILITY_TABLE` | Duplicated Code | fixed: import hằng |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| F1 | possibly wrong | `traceability.md` dòng BR-CAT-29.1, 29.2 | Ghi chú `Not assessed` nêu kịch bản ngoài cột Kịch bản | AC04 | fixed: bỏ ghi chú |
| F2 | possibly wrong | `rows` | Không còn bảng `Mã`/`Test` thì script xanh mà không kiểm | AC01 | fixed, TC-TRACE-012 |
| F3 | possibly wrong | `includes('PASS')` | Chữ "PASS" trong ghi chú tự do bị coi là ô PASS | AC01 | reported: báo đỏ, không lọt |
| F4 | possibly wrong | `TEST_CALL` | Khớp `it(` trong comment | AC01 | fixed cùng S1 |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-TRACE-001, 006, 007, 008, 010..012 | yes | `toEqual` trên chuỗi lỗi đầy đủ |
| AC02 | TC-TRACE-002..005 | yes | đủ 5 ca ticket nêu |
| AC03 | TC-TRACE-009; gate `script:conventions` | yes | dòng `package.json` không có test riêng; gate chứng minh |
| AC04 | `script:conventions` trên bảng thật; 3 test đổi tên chạy xanh | yes | Spec reviewer xác nhận 3 lần đổi tên |
| AC05 | gate verify | yes | lint, typecheck, conventions, tooling-tests GREEN |

### 4.4 Scope

`check-scope`: OK (8 planned, 0 shared). `package.json` chỉ đổi `conventions:check`. Không có file ngoài plan.

### 4.5 Requested changes

Không có.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | SHA trong ô PASS không được kiểm (ngoài phạm vi); SHA của 3 test đổi tên vẫn là commit cũ | low | người audit |
| 2 | S3, S4, S5, F3: giới hạn đã chấp nhận của parser | low | follow-up nếu bảng đổi cách viết |

## 6. Data left on shared environments

Không có.

## 7. Re-run

```bash
npx vitest run --project scripts scripts/check-traceability.spec.ts
npm run conventions:check
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/products.e2e-spec.ts test/system/catalog/product-image-audit.e2e-spec.ts
```
