---
status: todo
pr:
blocked-by: []
---

# Chốt module sở hữu bảng `users`

**What to build:** Một quyết định, ghi thành ADR, về module nào sở hữu bảng `users` (đọc ghi qua Persistence Port của mình), và các module khác lấy dữ liệu người dùng qua đâu. Sau đó chuyển code theo quyết định.

**Blocked by:** —

**Chờ quyết định:** ticket 05 "Module nào sở hữu bảng `users`" của Initiative `phase-0-decisions` trong workspace (`docs/plan/initiatives/phase-0-decisions/`). Người dùng chọn phương án ở đó (quyết định 2026-12-01: agent không tự chọn kiến trúc); task này giữ `todo` tới khi có ADR, rồi chỉ chuyển code theo ADR.

**Nguồn:** follow-up mở khi hoàn tất task 49 (2026-11-30): `identity/auth`, `identity/internal-account` và hồ sơ Khách hàng (task 37) cùng đọc ghi `users`, trái quy tắc mỗi bảng một module sở hữu của ADR 0015. Kế hoạch phát hành của workspace xếp việc này vào Phase 0 (Foundation, quyết định 2026-12-01), vì task 30 (tra cứu đơn của Khách hàng) và 53 thêm nơi đọc người dùng mới.

Work Item: `P0-IDN-BE-57` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Phạm vi

- [ ] Liệt kê mọi nơi đọc ghi `users` và cột của từng nơi.
- [ ] Trình bày các phương án (ví dụ: một module `identity/account` sở hữu và các feature khác gọi service của nó; hoặc tách bảng) cho người dùng chọn; ghi ADR.
- [ ] Chuyển code theo phương án đã chọn; chỉ module sở hữu chạm Prisma `user`.
- [ ] Luật lint hoặc test chặn module khác truy cập trực tiếp bảng `users`.
- [ ] Hành vi và Swagger không đổi.
