---
status: todo
pr:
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

- [ ] Seed mặc định khớp danh sách nhóm đã xác nhận; chạy `db:seed` hai lần không đổi kết quả.
- [ ] `npm run lint`, `typecheck`, `test` đạt.
