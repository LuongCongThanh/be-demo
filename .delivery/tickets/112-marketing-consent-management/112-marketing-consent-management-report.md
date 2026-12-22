# 112-marketing-consent-management: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [112-marketing-consent-management](../../../docs/supporting/plan/tasks/done/112-marketing-consent-management.md) — Hoàn thiện lựa chọn email marketing |
| Code | `feature/112-marketing-consent-management` — commits: `git log --oneline --grep "(112)"` |
| Date | 2026-12-22 |
| Mode | full (slices S1–S2) |
| Results | unit 112/112 (7 file liên quan) · e2e 57/57 (4 spec) · real API — |

## 1. Summary

AC01–AC05 đều đạt, không AC nào bị chặn. Khi đăng ký bằng email hoặc đăng nhập Google lần đầu, Khách hàng gửi `marketingConsent?` riêng, không bắt buộc. Có field thì ghi một dòng `consents` `MARKETING_EMAIL` kênh `SIGNUP`; Tài khoản Google đã có mà chưa chọn thì ghi kênh `ACCOUNT`, đã chọn thì giữ nguyên. `GET`/`PATCH /me/consents/marketing-email` (chỉ Khách hàng) đọc, đổi hoặc rút lựa chọn; gửi lại đúng giá trị đang có thì không thêm dòng. Mọi dòng đi qua bảng và Port `ConsentEvidence` của Ticket 103, backend ghi `PRIVACY_POLICY_VERSION`, client không được gửi phiên bản. Checkout từ chối field marketing. Nhánh Google mới được kiểm bằng verifier giả; kiểm với setup Google thật tạm hoãn (spec Q9).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Lựa chọn marketing riêng, tự nguyện, không tick sẵn khi đăng ký email hoặc Google lần đầu; không ảnh hưởng việc tạo hay đăng nhập | `auth-register.e2e-spec.ts` TC-MKT-001, 002, 005; `auth-google.e2e-spec.ts` TC-MKT-003, 004; `registration.service.spec.ts`; `google-login.service.spec.ts` | be_demo_test | ✅ | `.delivery/evidence/112-marketing-consent-management/e2e/AC01/` |
| AC02 | Xem, đổi, rút lựa chọn trong cài đặt; mỗi lần đổi là một Bằng chứng riêng | `me-marketing-consent.e2e-spec.ts` TC-MKT-007..010; `consent.service.spec.ts` | be_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | Dùng bảng và Port của Ticket 103; backend ghi `PRIVACY_POLICY_VERSION`, client không gửi | TC-MKT-005, 006; `consent.service.spec.ts` | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | Checkout không hỏi lựa chọn; MVP không gửi email marketing | `checkout.e2e-spec.ts` TC-MKT-011 | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | Test và traceability cho signup, Google lần đầu, đổi và rút | `step:script:e2e-contract-report`; `traceability.md` CMP-03/US-509; OpenAPI | — | ✅ | `…/logs/` (bước gate GREEN) |

AC01 ghi chú: nhánh Google (TC-MKT-003, 004 và unit `google-login.service.spec.ts`) chỉ được kiểm bằng verifier Google giả của e2e. Việc kiểm với setup Google thật tạm bỏ qua vì dự án chưa có cấu hình Google (người dùng quyết định ngày 2026-12-22, spec Q9).

Evidence index: `.delivery/evidence/112-marketing-consent-management/INDEX.md` (7 dòng, 0 FAIL). Look first: `e2e/AC02/` (đưa rồi rút lựa chọn tạo hai dòng `ACCOUNT`) và `e2e/AC01/` (hai test Google chạy bằng verifier giả).

### Verification

Gate: `.delivery/112-marketing-consent-management/logs/gate/verify/summary.md`, `verification.json`. `slice-gate --label verify --trace` → `GATE GREEN` với cả 14 bước: lint, typecheck, tests, e2e, cap:boundaries, script:conventions, script:boundaries-config, script:swagger, script:secrets, script:format, script:migrate-drift, scope, ac-trace, script:e2e-contract-report. `check-verification` → `VERIFICATION OK`. Bản ghi e2e: `.delivery/112-marketing-consent-management/logs/e2e.json`, 57/57. `script:e2e-contract-report` chạy vì controller và DTO đổi. Không có bước tuỳ chọn nào bị bỏ, không có ngoại lệ được chấp nhận. Mọi lệnh e2e chạy qua wrapper DB dùng chung: wrapper đã reset và seed `be_demo_test` về migration của worktree này trước gate.

Assertion chính:

- AC01: `test/shared/auth/auth-register.e2e-spec.ts:172` (một dòng `MARKETING_EMAIL` `SIGNUP` riêng, cạnh dòng `DATA_PROCESSING`), `:190`, `:194` (không có field hoặc email đã có thì không ghi, vẫn `202`); `test/shared/auth/auth-google.e2e-spec.ts:182`, `:190`, `:195`; `src/modules/auth/services/signup/registration.service.spec.ts:66`.
- AC02: `test/storefront/administration/me-marketing-consent.e2e-spec.ts:43` (chưa chọn thì `null`), `:54`, `:58`, `:59` (hai dòng `ACCOUNT`, GET trả `false`), `:68`, `:69` (cùng giá trị không thêm dòng), `:86`–`:92` (401, 403, không ghi gì); `src/modules/administration/compliance/services/consent.service.spec.ts:69`, `:75`.
- AC03: `auth-register.e2e-spec.ts:204`, `:206` (gửi `policyVersion` → 400, không tạo gì), `:215` (dòng mang `policyVersion` của cấu hình); `me-marketing-consent.e2e-spec.ts:80`, `:82`; `consent.service.spec.ts:59`.
- AC04: `test/storefront/checkout/checkout.e2e-spec.ts:230`, `:231` (quote và COD kèm `marketingConsent` → 400), `:233`, `:234` (không có đơn, không thêm dòng consent).
- AC05: bước `script:e2e-contract-report` GREEN trong gate verify; `docs/openapi/openapi.json` có `/api/v1/me/consents/marketing-email`.

## 3. External requests

Không có.

## 4. Code review

Mode `parallel`: hai worker mới, Standards đọc `review-standards.diff`, Spec đọc `review-spec.diff` + `review-test-titles.txt`; fixed point `HEAD`. Một vòng sửa (review-r1), gate `review-r1` và verify sau sửa xanh.

Repair sau rebase lên `dev` (PR #344 merge trước; conflict chỉ ở `.delivery/retro-queue.md`, giữ cả hai mục): gate S1, final, verify xanh, e2e 57/57, `VERIFICATION OK`. Kiểm lại review bằng một lượt của main session: patch-id của diff code, test, docs (trừ `.delivery/`) trùng hệt bản hai worker đã review, nên không review lại bằng worker.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | minor | consent.service.spec.ts, google-login.service.spec.ts, registration.service.spec.ts | Port `ConsentRepository`/`ConsentEvidence` giả bằng `vi.fn()` | strategy.md:43 fake in-memory đúng Port | fixed: `compliance/testing/in-memory-consent.repository.ts`, `auth/testing/in-memory-consent-evidence.ts` |
| S2 | minor | me-marketing-consent.e2e-spec.ts (TC-MKT-012 cũ) | Test chỉ kiểm wiring contract recorder | strategy.md:11 | reverted: AC05 dùng `step:script:e2e-contract-report` |
| S3 | minor | test/storefront/user-profile/me-marketing-consent.e2e-spec.ts | Sai thư mục audience/module | strategy.md:21 | fixed: chuyển sang `test/storefront/administration/` |
| S4 | smell | prisma-consent.repository.ts | Lặp `where`/`orderBy` | — | fixed (gộp truy vấn) |
| S5 | smell | consent.model.ts `MarketingChoice` | Kiểu kết quả nằm ở models | module-architecture §3 | reported |
| S6 | smell | storefront/dto/marketing-consent.dto.ts | Comment trích gotcha sai ngữ cảnh | — | fixed: tách `marketing-consent-response.dto.ts` |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | google-login.service.ts | Tài khoản PENDING thiếu `consent` mà gửi `marketingConsent` chưa có test | AC01 | fixed: test unit `google-login.service.spec.ts:313` |
| P2 | missing | google-login.dto.ts | `marketingConsent` không phải boolean ở `/auth/google` chưa có test | AC01 | fixed: `auth-google.e2e-spec.ts:201` (400, không tạo gì) |
| P3 | missing | AC04 "MVP không gửi email marketing" | Không có assertion chạy được | AC04 | reported: kiểm bằng đọc code, `src` không có chỗ gửi marketing |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-MKT-001..004 (e2e), `registration.service.spec.ts`, `google-login.service.spec.ts` | yes | Google chỉ kiểm bằng verifier giả (Q9) |
| AC02 | TC-MKT-007..010, `consent.service.spec.ts` | yes | Đưa rồi rút tạo hai dòng `ACCOUNT`; cùng giá trị không thêm |
| AC03 | TC-MKT-005, 006, `consent.service.spec.ts` | yes | `policyVersion` từ client → 400 |
| AC04 | TC-MKT-011 | yes | Phần "không gửi email" kiểm bằng đọc code (P3) |
| AC05 | `step:script:e2e-contract-report`, `traceability.md` CMP-03 | yes | OpenAPI có route mới |

### 4.4 Scope

`check-scope`: GREEN. File chung: `src/common/swagger/api-tags.ts` (tag mới), `docs/openapi/openapi.json` (sinh lại), `test/storefront/checkout/checkout.e2e-spec.ts` (TC-MKT-011). Tách `linkActive`/`activatePending` trong Google login để ghi marketing ở một chỗ; không có file ngoài plan.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-22 | Tạm bỏ kiểm nhánh Google với setup Google thật, giữ code, ghi chú và cho Ticket sang done (spec Q9) | — | Verifier Google giả trong e2e |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Nhánh Google chưa được kiểm với setup Google thật (spec Q9) | low | user |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | — | Không có (chỉ dùng `be_demo_test` local) |

## 7. Re-run

```bash
dt slice-gate --key 112-marketing-consent-management --label verify --trace --specs test/shared/auth/auth-register.e2e-spec.ts,test/shared/auth/auth-google.e2e-spec.ts,test/storefront/administration/me-marketing-consent.e2e-spec.ts,test/storefront/checkout/checkout.e2e-spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/shared/auth/auth-register.e2e-spec.ts test/shared/auth/auth-google.e2e-spec.ts test/storefront/administration/me-marketing-consent.e2e-spec.ts test/storefront/checkout/checkout.e2e-spec.ts --reporter=json --outputFile=.delivery/112-marketing-consent-management/logs/e2e.json
dt collect-evidence --key 112-marketing-consent-management --results .delivery/112-marketing-consent-management/logs/e2e.json
dt check-verification --key 112-marketing-consent-management
```
