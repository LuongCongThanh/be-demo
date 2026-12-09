---
status: in-progress
pr:
blocked-by: []
---

# Reject the wrong account type at login with X-Client-Surface

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** `POST /auth/login` nhận mọi loại Tài khoản; Storefront tự lọc theo `role`, CMS tự chặn `CUSTOMER` bằng `403` riêng. BR-AUTH-08 đòi server từ chối sai bề mặt bằng cùng lỗi như sai mật khẩu. Thiết kế: [architecture/modules/auth.md §4.1](../../../../canonical/architecture/modules/auth.md#41-header-x-client-surface).

**Phạm vi.**

- [x] `POST /auth/login` và `POST /auth/google` đọc header `X-Client-Surface: storefront | backoffice`. Thiếu hoặc giá trị lạ: `400`.
- [x] `storefront` chỉ nhận `CUSTOMER`; `backoffice` chỉ nhận `STAFF`, `ADMIN`. Sai loại: `401` với đúng body của sai mật khẩu (không có `code`, ADR 0025), và không cấp phiên. Ở `POST /auth/login`, kiểm bề mặt **sau** khi so mật khẩu đúng, cùng chỗ kiểm `DISABLED`, để thời gian phản hồi không lộ loại Tài khoản.
- [x] `POST /auth/google` với `backoffice`: `401` lỗi chung ngay, trước khi xác minh `idToken` (back-office không có đăng nhập Google, US-1202 AC3; không có bí mật nào để lộ).
- [x] Các API khác bỏ qua header này; CORS cho phép header.
- [x] OpenAPI khai header là bắt buộc ở hai route.
- [x] Test e2e: bốn tổ hợp loại Tài khoản × bề mặt; thiếu header `400`; so sánh body lỗi sai bề mặt và sai mật khẩu giống hệt nhau.

**Ngoài phạm vi.** Client gắn header (CMS Ticket 15, Storefront Ticket 50).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện).

**Tiêu chí hoàn tất.**

- [x] Breaking Change (header bắt buộc mới).
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

- **Breaking Change:** `POST /auth/login` và `POST /auth/google` bắt buộc header `X-Client-Surface: storefront | backoffice`; thiếu hoặc giá trị lạ trả `400`. CMS Ticket 15 và Storefront Ticket 50 phải gắn header trước khi triển khai cùng Backend.
- Sai loại Tài khoản: `401` với đúng body của sai mật khẩu (không `code`), không cấp phiên; ở login kiểm sau khi mật khẩu đúng, cùng chỗ `DISABLED`. `POST /auth/google` với `backoffice`: `401` trước khi xác minh `idToken`.
- CORS liệt kê rõ header cho phép ở `src/bootstrap/cors.ts` (gồm `X-Client-Surface`) thay cho phản chiếu mọi header; client gửi header khác (ví dụ header tracing) cần thêm vào danh sách.
- OpenAPI (`docs/openapi/openapi.json`) khai header bắt buộc ở hai route. Mọi e2e gọi hai route đã gửi header qua `test/support/client-surface.ts`.
- Origin CMS trong CORS (`CMS_URL`, 12-configuration.md §6) chưa làm: biến thuộc Ticket 96/103.
