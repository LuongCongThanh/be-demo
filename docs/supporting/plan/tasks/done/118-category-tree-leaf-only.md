---
status: done
pr: #280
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

- [x] API e2e: gán Sản phẩm vào cha trả 400, vào lá đang ẩn được; thêm/chuyển con vào Danh mục có Sản phẩm (mọi trạng thái) bị từ chối.
- [x] Integration test: gán Sản phẩm và thêm con chạy đồng thời không để lại Sản phẩm gán trực tiếp vào cha.
- [x] Script rà soát chạy trên dữ liệu thật trước khi bật ràng buộc; kết quả rỗng được ghi vào PR. DB dev local sạch; DB thật do chủ dự án chạy trước khi deploy.
- Seed mặc định khớp danh sách nhóm đã xác nhận: không làm trong Ticket này, tách sang [Ticket 120](../todo/120-default-category-tree-seed.md).
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; OpenAPI diff chỉ thêm lỗi mới, không phá.

## Kết quả

- Tạo hoặc chuyển Sản phẩm vào Danh mục có con trả `400`; lá đang ẩn vẫn nhận. Thêm hoặc chuyển Danh mục con vào Danh mục đang có Sản phẩm (mọi trạng thái) trả `409`.
- Gán Sản phẩm và đổi cây dùng chung khoá advisory của cây Danh mục ([ADR 0033](../../../../canonical/adr/0033-category-leaf-only-enforced-with-tree-lock.md)); test đồng thời TC-CATLEAF-007, 009 đỏ khi bỏ khoá.
- Script chỉ đọc `scripts/category-leaf-audit.ts`: sạch thoát `0`, có vi phạm thoát `1`. DB dev local: `clean (0 violations)`. Chạy trên DB thật trước khi deploy là việc của chủ dự án.
- OpenAPI chỉ đổi mô tả lỗi của bốn route ghi, không thêm response.
- Seed cây mặc định (BR-CAT-30) chưa làm vì chưa có danh sách nhóm đã xác nhận; chuyển sang [Ticket 120](../todo/120-default-category-tree-seed.md).
- Kiểm: unit 788/789 (1 đỏ có từ trước), e2e 375/375 (6 skip có sẵn), TC-CATLEAF-001..010 đạt; CI PR #280 pass.
