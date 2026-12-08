---
status: todo
pr:
blocked-by: []
---

# Chốt module sở hữu bảng `users`

**What to build:** Một ADR xác nhận module `identity` sở hữu bảng `users`, và một luật lint hoặc test chặn code ngoài `identity` chạm bảng này.

**Blocked by:** —

**Quyết định (2026-12-02):** ticket 05 "Module nào sở hữu bảng `users`" của Initiative `phase-0-decisions` trong workspace (`docs/plan/initiatives/phase-0-decisions/issues/05-users-table-owner.md`). Quy tắc sở hữu bảng ở `docs/canonical/architecture/02-modules.md` §2 tính theo **module**, và bảng đó đã ghi `identity` sở hữu `users`. Ba nơi ghi (`auth`, `internal-account`, `access`) đều là feature bên trong `identity`, nên không có vi phạm ở cấp module. Ba feature giữ ba Persistence Port riêng; không gom về một `identity/account`, không tách bảng. Module khác lấy dữ liệu người dùng qua service public của `identity`.

**Nguồn:** follow-up mở khi hoàn tất task 49 (2026-11-30). Kế hoạch phát hành của workspace xếp việc này vào Phase 0 (Foundation, quyết định 2026-12-01), vì task 30 (tra cứu đơn của Khách hàng) và 53 thêm nơi đọc người dùng mới. Mọi nơi đọc ghi `users` hiện tại: research ticket 04 của cùng Initiative (nhánh `research/users-table-access` của workspace).

Work Item: `P0-IDN-BE-57` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Phạm vi

- [ ] ADR mới trong `docs/canonical/adr/`: module `identity` sở hữu `users`; chủ sở hữu bảng tính theo module, feature trong cùng module được có Port riêng; module khác đi qua service public của `identity`. Nêu phương án bị loại (gom về một `identity/account`, tách bảng) và lý do.
- [ ] Luật lint hoặc test: code ngoài `src/modules/auth` và `src/modules/user-profile` (mỗi module chỉ ghi cột của mình, ADR 0023) gọi Prisma `user` (`tx.user`, `prisma.user`) hoặc SQL thô trên `users` thì fail. Ngoại lệ duy nhất: `prisma/seed.ts`. Có test chứng minh luật bắt được một vi phạm.
- [ ] Không chuyển code giữa các feature; hành vi và Swagger không đổi.

## Ngoài phạm vi

- `customer_addresses` thuộc module `customer` trong kiến trúc mục tiêu nhưng đang nằm trong `identity/auth`: xử lý khi module `customer` được tạo.
