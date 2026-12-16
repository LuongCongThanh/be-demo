---
status: done
pr: '#307'
blocked-by: []
---

# Seed cây Danh mục mặc định

## Yêu cầu

**Nguồn:** BR-CAT-30 (`docs/canonical/business/04-business-rules.md`); tách từ AC04 của [Ticket 118](../done/118-category-tree-leaf-only.md) vì chưa có danh sách nhóm đã xác nhận.

**Chờ:** chủ dự án hoặc PO chốt danh sách nhóm cửa hàng thực bán (tên nhóm cấp 1 và cấp con nếu có). Hai phương án đã nêu khi làm Ticket 118: (a) liệt kê tên và cấp con, seed đúng danh sách, upsert theo slug; (b) dùng năm nhóm của BR-CAT-30 (Bộ vest, Áo, Quần, Giày, Phụ kiện), một cấp.

**Việc cần làm:**

- Seed cây mặc định chỉ gồm các nhóm đã xác nhận; không sinh nhánh tổ hợp kiểu dáng, không sao chép toàn bộ menu tham khảo.
- Seed chạy lại không tạo trùng (upsert theo slug) và không động vào Danh mục Admin đã tạo.

### Tiêu chí nghiệm thu

- [x] Seed mặc định khớp danh sách nhóm đã xác nhận; chạy `db:seed` hai lần không đổi kết quả.
- [x] `npm run lint`, `typecheck`, `test` đạt.

## Kết quả

PR #307. Chủ dự án chọn phương án (b) ngày 2026-12-17: năm nhóm BR-CAT-30, một cấp. `npm run db:seed` tạo Danh mục gốc Bộ vest, Áo, Quần, Giày, Phụ kiện (slug `bo-vest`, `ao`, `quan`, `giay`, `phu-kien`, bằng `toSlug` của app), upsert theo slug với `update: {}`. Sản phẩm mẫu chuyển từ bốn Danh mục mẫu tiếng Anh sang Áo, Quần, Giày, Phụ kiện. DB đã seed bản cũ giữ nguyên Danh mục và Sản phẩm có sẵn.

- Kiểm tra ngày 2026-12-17: `prisma/seed-categories.spec.ts` 4 test; `npm run test` 592/592; `npm run test:e2e` 419 đạt, 6 skip có từ trước; `npm run db:seed` chạy lại trên `be_demo_test` không đổi số Danh mục.
- Ghi chép giao Ticket: `.delivery/120-default-category-tree-seed/`, `.delivery/tickets/120-default-category-tree-seed/`.
