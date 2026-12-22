# 112-marketing-consent-management: Plan

Spec: [112-marketing-consent-management-spec.md](112-marketing-consent-management-spec.md) (decisions and questions: spec section 5). Mode: full.

Mẫu: Port `ConsentEvidence` của Ticket 103 thêm hai hàm marketing, adapter vẫn là `AdministrationService` (Q8). Route cài đặt đặt ở `administration/compliance` (Q1). Không đổi Prisma schema.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC03 | `consent-evidence.port.ts`, `consent.service.ts`, `administration.service.ts`, DTO register/Google, `registration.service.ts`, `google-login.service.ts` | `consent.service.spec.ts`, `registration.service.spec.ts`, `google-login.service.spec.ts` | TC-MKT-001..006 | — |
| S2 | AC02, AC04, AC05 | `compliance/storefront/`, `consent.repository.ts`, `administration.module.ts`, `openapi.json`, canonical docs | `consent.service.spec.ts` | TC-MKT-007..011 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | src/modules/auth/api/dto/register.dto.ts, src/modules/auth/api/dto/google-login.dto.ts, src/modules/auth/services/signup/registration.service.ts, src/modules/auth/services/login/google-login.service.ts, src/modules/auth/services/email-link/set-password.service.spec.ts, src/modules/auth/testing/in-memory-consent-evidence.ts, test/shared/auth/auth-register.e2e-spec.ts, test/shared/auth/auth-google.e2e-spec.ts | `marketingConsent?: boolean` (Q3); register chỉ ghi khi tạo mới (Q4); Google ghi khi Tài khoản chưa có lựa chọn, không ghi đè (Q2); kênh `SIGNUP` khi tạo, `ACCOUNT` khi bổ sung (Q8); fake in-memory của Port `ConsentEvidence` cho spec auth (file riêng: `auth-test-fakes.ts` sẽ vượt 200 dòng) | — | không ghi khi field vắng; login/tạo Tài khoản không đổi |
| AC03 | src/modules/auth/services/contracts/consent-evidence.port.ts, src/modules/administration/services/administration.service.ts, src/modules/administration/compliance/services/consent.service.ts, src/modules/administration/compliance/models/consent.model.ts, src/modules/administration/compliance/testing/in-memory-consent.repository.ts, docs/canonical/architecture/11-database.md | Port thêm `hasMarketingDecision`, `recordMarketingChoice`; ghi `PRIVACY_POLICY_VERSION` lúc ghi; tài liệu bỏ `users.marketing_opt_in` (Q6); fake in-memory `ConsentRepository` cho `consent.service.spec.ts` | — | client gửi `policyVersion` → 400 |
| AC02 | src/modules/administration/compliance/storefront/controllers/me-marketing-consent.controller.ts, src/modules/administration/compliance/storefront/dto/marketing-consent.dto.ts, src/modules/administration/compliance/storefront/dto/marketing-consent-response.dto.ts, src/modules/administration/compliance/services/contracts/consent.repository.ts, src/modules/administration/compliance/data/prisma-consent.repository.ts, src/modules/administration/administration.module.ts, src/common/swagger/api-tags.ts, test/storefront/administration/me-marketing-consent.e2e-spec.ts | `GET`/`PATCH /me/consents/marketing-email` chỉ Khách hàng; repo trả quyết định mới nhất kèm thời điểm; cùng giá trị không thêm dòng (Q5) | — | chưa chọn → `{ granted: null, decidedAt: null }` |
| AC04 | test/storefront/checkout/checkout.e2e-spec.ts | checkout gửi `marketingConsent` → 400, không có dòng `consents` mới | — | — |
| AC05 | docs/openapi/openapi.json, docs/canonical/testing/traceability.md, docs/canonical/architecture/modules/administration.md, docs/canonical/architecture/modules/auth.md, docs/canonical/architecture/03-api.md | OpenAPI sinh lại; CMP-03/US-509 PASS lúc ship; "Hiện trạng" bỏ câu "chưa có marketing_email, /me/consents" | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/modules/auth/services/contracts/consent-evidence.port.ts | Port ghép hai module; thêm hàm chỉ ở đây | hai hàm `data_processing` giữ nguyên | `registration`, `google-login`, `set-password`, `require-consent.util`, composition |

## 2. Tests per AC

Test design: `.delivery/112-marketing-consent-management/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | registration.service.spec.ts: tạo mới với `true`/`false` ghi một dòng, vắng không ghi, email đã có không ghi; google-login.service.spec.ts: tạo mới ghi `SIGNUP`, Tài khoản chưa có lựa chọn ghi `ACCOUNT`, đã có thì không ghi đè, `PENDING` thiếu đồng ý chỉ gửi `marketingConsent` → `consent_required` và không dòng marketing<br>auth-register.e2e-spec.ts: TC-MKT-001 `marketingConsent=true` → 202 + dòng `MARKETING_EMAIL`; TC-MKT-002 không field → không dòng<br>auth-google.e2e-spec.ts: TC-MKT-003 Google mới `false` → dòng `granted=false`; TC-MKT-004 Tài khoản đã có chưa chọn → ghi, đã chọn → giữ nguyên; `marketingConsent` null hoặc không phải boolean → 400 | — | — | — |
| AC02 | consent.service.spec.ts: đổi giá trị thêm dòng, cùng giá trị không thêm, chưa có quyết định luôn ghi<br>me-marketing-consent.e2e-spec.ts: TC-MKT-007 GET chưa chọn → null; TC-MKT-008 PATCH true rồi false → hai dòng `ACCOUNT`, GET trả false; TC-MKT-009 PATCH cùng giá trị → không thêm dòng; TC-MKT-010 không đăng nhập 401, Tài khoản nội bộ 403 | — | — | — |
| AC03 | consent.service.spec.ts: dòng marketing mang `PRIVACY_POLICY_VERSION` của cấu hình<br>auth-register.e2e-spec.ts: TC-MKT-005 kèm `policyVersion` → 400; TC-MKT-006 dòng ghi có phiên bản cấu hình | — | — | — |
| AC04 | checkout.e2e-spec.ts: TC-MKT-011 checkout kèm `marketingConsent` → 400, không dòng consent mới | — | — | — |
| AC05 | — (step:script:e2e-contract-report) | — | — | — |

Đường dẫn: `test/shared/auth/auth-register.e2e-spec.ts`, `test/shared/auth/auth-google.e2e-spec.ts`, `test/storefront/administration/me-marketing-consent.e2e-spec.ts` (mới), `test/storefront/checkout/checkout.e2e-spec.ts`.

## 6. Test → evidence map

`.delivery/112-marketing-consent-management/evidence-map.json`, khoá là tên test đầy đủ theo JSON của runner: TC-MKT-001, 003, 004 → AC01; TC-MKT-006 → AC03; TC-MKT-008 → AC02; TC-MKT-011 → AC04; `step:script:e2e-contract-report` → AC05.
