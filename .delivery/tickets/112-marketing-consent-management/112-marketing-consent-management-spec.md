# 112-marketing-consent-management: Hoàn thiện lựa chọn email marketing — Spec

|  |  |
| --- | --- |
| Ticket | [112](../../../docs/supporting/plan/tasks/todo/112-marketing-consent-management.md) |
| Linked docs | US-509, US-501 AC2, US-502 AC2–3, CMP-02/03 (`06-compliance.md`), `07-identity-access.md` §3.2, `modules/administration.md` §2.3/§2.4.1, ADR 0030, Ticket 103 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

Khách hàng chọn riêng việc nhận email marketing khi tạo Tài khoản bằng email hoặc lần đầu đăng nhập Google, rồi xem, đổi hoặc rút lựa chọn trong cài đặt Tài khoản. Mỗi quyết định là một dòng `consents` (`MARKETING_EMAIL`) qua bảng và Port `ConsentEvidence` của Ticket 103; backend ghi `PRIVACY_POLICY_VERSION`. Checkout không hỏi, MVP không gửi email marketing. Giao lần đầu, không có commit trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Khi đăng ký email hoặc lần đầu đăng nhập Google, email marketing là lựa chọn riêng, tự nguyện và không tick sẵn; không ảnh hưởng việc tạo hoặc đăng nhập Tài khoản | local | — | `marketingConsent?` ở `POST /auth/register`, `POST /auth/google`; ghi dòng `MARKETING_EMAIL` | auth | — |
| AC02 | Khách hàng xem, đổi hoặc rút lựa chọn trong cài đặt Tài khoản. Mỗi lần đổi tạo một Bằng chứng đồng ý riêng | local | — | `GET`/`PATCH /me/consents/marketing-email`, kênh `ACCOUNT` | administration/compliance | — |
| AC03 | Dùng bảng và interface của Ticket 103, không tạo cơ chế lưu thứ hai. Backend ghi `PRIVACY_POLICY_VERSION` đang hiệu lực; client không gửi phiên bản | local | — | chỉ `consents` + `ConsentEvidence`; sửa tài liệu `users.marketing_opt_in` | administration, auth | — |
| AC04 | Không hỏi lựa chọn ở checkout. MVP không gửi email marketing | local | — | test: checkout từ chối field marketing, không có dòng consent | checkout (chỉ kiểm) | — |
| AC05 | Cập nhật test và traceability cho các nhánh signup, Google lần đầu, đổi và rút lựa chọn | local | — | unit + e2e, `traceability.md` CMP-03/US-509, OpenAPI | test, docs | — |

To code: AC01–AC05. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /auth/register` | changed | thêm `marketingConsent?: boolean`; response giữ `202` chung | AC01 |
| `POST /auth/google` | changed | thêm `marketingConsent?: boolean`; response không đổi | AC01 |
| `GET /me/consents/marketing-email` | new | Khách hàng; `{ granted: boolean \| null, decidedAt: string \| null }` | AC02 |
| `PATCH /me/consents/marketing-email` | new | Khách hàng; body `{ granted: boolean }`; response như `GET` | AC02 |

New errors to handle: `400` khi gửi `policyVersion` hoặc `granted` không phải boolean; `401` chưa đăng nhập; `403` Tài khoản nội bộ.

## 4. Screens / modules

- `auth`: DTO register/Google nhận `marketingConsent`; `registration.service` và `google-login.service` gọi Port ghi lựa chọn.
- `ConsentEvidence` Port (`auth/services/contracts`) thêm hàm ghi marketing; adapter ở `composition/consent-evidence.module.ts` gọi `AdministrationService`.
- `administration/compliance`: service ghi/đọc quyết định marketing mới nhất; controller storefront `/me/consents/marketing-email` (Q1).
- Không đổi Prisma schema (enum `MARKETING_EMAIL` đã có).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC02 | Route `/me/consents` đặt ở module nào | A controller storefront trong `administration/compliance`; B `user-profile` gọi qua Port mới | A: administration.md §2.4.1 đặt route ở compliance, không thêm ngoại lệ phụ thuộc | A | `modules/administration.md` §2.4.1 | no |
| Q2 | AC01 | Google lần đầu với Tài khoản đã có, chưa có lựa chọn (US-502 AC3) | A nhận `marketingConsent` ở `/auth/google` + GET trả `null` để client hỏi; B cờ mới trong login response | A: ghi khi Tài khoản chưa có lựa chọn; không ghi đè lựa chọn cũ; login response không đổi | A | US-502 AC3; `07-identity-access.md` §3.2 | no |
| Q3 | AC01 | Bỏ trống ở signup | A field tuỳ chọn: có thì ghi (cả `false`), không có thì không ghi; B bắt buộc | A: CMP-03 "không bắt buộc", "lưu lựa chọn"; client cũ không vỡ | A | CMP-03; US-509 AC1 | no |
| Q4 | AC01 | Đăng ký lại với email đã có (Chờ kích hoạt/Hoạt động) | — | Không ghi marketing; vẫn `202` chung | như đề xuất | default: sibling answers (Ticket 103: không ghi đồng ý thay chủ Tài khoản) | no |
| Q5 | AC02 | `PATCH` cùng giá trị đang có | A không thêm dòng; B luôn thêm | A: AC02 "mỗi lần đổi"; chưa có quyết định thì luôn ghi | A | ticket AC02 wording | no |
| Q6 | AC03 | `11-database.md` mô tả cột `users.marketing_opt_in` không có trong schema | A sửa tài liệu, nguồn là `consents`; B thêm cột | A: thêm cột là cơ chế lưu thứ hai, trái AC03 | A | ticket AC03 | no |
| Q7 | AC01 | Kích hoạt bằng Link (`set-password`) cho Tài khoản chưa có lựa chọn | — | Ngoài phạm vi; Khách hàng chọn sau ở cài đặt (AC02) | như đề xuất | default: scope = ACs (AC01 chỉ nêu signup email và Google) | no |
| Q8 | AC01, AC02 | Tên field và kênh | — | `marketingConsent` ở auth; `{ granted, decidedAt }` ở `/me`; kênh `SIGNUP` khi tạo mới, `ACCOUNT` khi bổ sung hoặc đổi | như đề xuất | GLOSSARY `MarketingConsent`; administration.md §2.3 | no |
| Q9 | AC01 | Chưa có setup Google thật | A giữ nhánh Google, kiểm bằng verifier giả; B bỏ nhánh Google | A: không revert; ghi chú kiểm với Google thật tạm hoãn; ticket vẫn done | A: giữ code, ghi chú tạm skip kiểm Google thật, ticket sang done | user, 2026-12-22 (review) | no |

New glossary terms: none (`MarketingConsent` đã có).

## 7. Source change history

—
