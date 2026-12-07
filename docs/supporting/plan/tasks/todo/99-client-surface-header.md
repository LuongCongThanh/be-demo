---
status: todo
pr:
blocked-by: []
---

# Reject the wrong account type at login with X-Client-Surface

Cross-repo blocked by: —

Work Item: `P2-IDN-BE-99` trong Phase 2.

## Yêu cầu

**Vấn đề.** `POST /auth/login` nhận mọi loại Tài khoản; Storefront tự lọc theo `role`, CMS tự chặn `CUSTOMER` bằng `403` riêng. BR-AUTH-08 đòi server từ chối sai bề mặt bằng cùng lỗi như sai mật khẩu. Thiết kế: [architecture/modules/identity.md §4.1](../../../../canonical/architecture/modules/identity.md#41-header-x-client-surface).

**Phạm vi.**

- [ ] `POST /auth/login` và `POST /auth/google` đọc header `X-Client-Surface: storefront | backoffice`. Thiếu hoặc giá trị lạ: `400`.
- [ ] `storefront` chỉ nhận `CUSTOMER`; `backoffice` chỉ nhận `STAFF`, `ADMIN`. Sai loại: `401` với đúng mã và thông báo của sai mật khẩu, và không cấp phiên.
- [ ] `POST /auth/google` với `backoffice`: `401` lỗi chung (back-office không có đăng nhập Google, US-1202 AC3).
- [ ] Các API khác bỏ qua header này; CORS cho phép header.
- [ ] OpenAPI khai header là bắt buộc ở hai route.
- [ ] Test e2e: bốn tổ hợp loại Tài khoản × bề mặt; thiếu header `400`; so sánh body lỗi sai bề mặt và sai mật khẩu giống hệt nhau.

**Ngoài phạm vi.** Client gắn header (CMS Ticket 15, Storefront Ticket 50).

**Tiêu chí hoàn tất.**

- [ ] Breaking Change (header bắt buộc mới).
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
