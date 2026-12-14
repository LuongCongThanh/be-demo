---
status: todo
pr:
blocked-by: []
---

# Cây Danh mục mặc định và chỉ gán Sản phẩm vào Danh mục lá

## Yêu cầu

**Nguồn:** BR-CAT-30, BR-CAT-32, BR-CAT-32.1, BR-CAT-32.2 (`docs/canonical/business/04-business-rules.md`); US-801 AC1, AC6, AC7, AC9; [sơ đồ tạo Danh mục](../../../../canonical/business/09-module-activity-flows.md#2-category-tạo-danh-mục).

**Ngoài phạm vi:** Nhóm giới thiệu (BR-CAT-31, US-801 AC8) thuộc giai đoạn sau.

**Việc cần làm:**

- Tạo và cập nhật Sản phẩm chỉ nhận Danh mục lá; Danh mục cha bị từ chối. Được chọn lá đang ẩn, kể cả khi tổ tiên bị ẩn; không đổi trạng thái Sản phẩm (BR-CAT-32.1).
- Thêm hoặc chuyển Danh mục con vào Danh mục đang có Sản phẩm gán trực tiếp bị từ chối, kể cả khi chỉ có Sản phẩm Nháp hoặc Ngừng bán. Không tự chuyển Sản phẩm.
- Giữ quy tắc khi gán Sản phẩm và thay đổi cây diễn ra đồng thời (khoá hàng hoặc ràng buộc ở cơ sở dữ liệu, chọn khi triển khai).
- Trước khi bật ràng buộc: script rà soát liệt kê mọi Sản phẩm đang gán vào Danh mục cha; Admin gán lại thủ công; chỉ bật khi danh sách rỗng (BR-CAT-32.2).
- Seed cây mặc định chỉ gồm các nhóm cửa hàng thực bán đã xác nhận; không sinh nhánh tổ hợp kiểu dáng, không sao chép toàn bộ menu tham khảo (BR-CAT-30).

### Tiêu chí nghiệm thu

- [ ] API e2e: gán Sản phẩm vào cha trả 400, vào lá đang ẩn được; thêm/chuyển con vào Danh mục có Sản phẩm (mọi trạng thái) bị từ chối.
- [ ] Integration test: gán Sản phẩm và thêm con chạy đồng thời không để lại Sản phẩm gán trực tiếp vào cha.
- [ ] Script rà soát chạy trên dữ liệu thật trước khi bật ràng buộc; kết quả rỗng được ghi vào PR.
- [ ] Seed mặc định khớp danh sách nhóm đã xác nhận.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; OpenAPI diff chỉ thêm lỗi mới, không phá.
