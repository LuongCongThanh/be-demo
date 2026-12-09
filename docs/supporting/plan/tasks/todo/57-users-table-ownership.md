---
status: todo
pr:
blocked-by: []
---

# Chặn bằng lint mọi truy cập bảng `users` ngoài `auth` và `user-profile`

## Yêu cầu

**What to build:** Một luật lint hoặc test làm fail khi code ngoài `src/modules/auth` và `src/modules/user-profile` chạm bảng `users`.

**Blocked by:** —

**Quyết định:** [ADR 0023](../../../../canonical/adr/0023-split-identity-into-auth-and-user-profile.md) (2026-12-08) đã chốt việc sở hữu: `auth` và `user-profile` chia bảng `users` theo cột, và module khác lấy dữ liệu Tài khoản qua `AuthService`. Quyết định cũ của ticket này ("module `identity` sở hữu `users`", ticket 05 của Initiative `phase-0-decisions` trong workspace) đã bị ADR 0023 thay, nên ticket không viết ADR mới. ADR 0023 ghi ranh giới cột hiện chỉ giữ bằng review cho tới khi ticket này có luật lint (mục Hệ quả).

**Nguồn:** follow-up mở khi hoàn tất task 49 (2026-11-30). Kế hoạch phát hành của workspace xếp việc này vào Phase 0 (Foundation, quyết định 2026-12-01), vì task 30 (tra cứu đơn của Khách hàng) và 53 thêm nơi đọc Tài khoản mới.

Work Item: `P0-IDN-BE-57` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

### Phạm vi

- [ ] Luật lint hoặc test: code ngoài `src/modules/auth` và `src/modules/user-profile` gọi Prisma `user` (`tx.user`, `prisma.user`) hoặc SQL thô trên `users` thì fail. Ngoại lệ duy nhất: `prisma/seed.ts`. Có test chứng minh luật bắt được một vi phạm.
- [ ] Ranh giới theo cột giữa `auth` và `user-profile` (ADR 0023) vẫn giữ bằng review: lint không phân biệt được cột. Ghi rõ giới hạn này trong comment của luật và trong `## Kết quả`.
- [ ] Không chuyển code; hành vi và Swagger không đổi.

### Ngoài phạm vi

- Lint theo cột trong `users`.
- `customer_addresses`: ADR 0023 đã giao cho `user-profile`; ticket này không xử lý.
