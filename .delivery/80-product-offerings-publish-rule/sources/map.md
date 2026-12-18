# Snapshot có phạm vi: product-offerings/map.md

Giữ: Destination, Decisions so far (hàng 03, 09, 11) và đoạn bổ sung 2026-12-12. Bỏ hàng khác.

# Map quyết định: Hàng có sẵn và May đo

## Destination

Chốt mọi quyết định còn mở trong đề xuất Backend (`roadmap.md`, đã xoá, xem [archive](../../../archive/README.md)) để viết được Ticket triển khai cho Sản phẩm bán Hàng có sẵn, May đo hoặc cả hai. Kết quả là `GLOSSARY.md` có thuật ngữ mới, ADR cho các quyết định khó đảo ngược, quy tắc và user story đã sửa, Work Item trong Phase của workspace, và Ticket trong `tasks/todo/`.
## Decisions so far

Mọi quyết định đã ghi vào nguồn sự thật: `GLOSSARY.md`, [ADR 0019](../../../../canonical/adr/0019-product-lifecycle-with-toggled-offerings.md), [ADR 0020](../../../../canonical/adr/0020-suit-links-products-and-cart-holds-only-variants.md), BR-CAT-01, 02, 04, 05, 06, 08, 14, 20..32 và US-101, 102, 104, 801, 802, 803, 806..808.

| # | Câu hỏi | Đã chốt |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 03 | Mô hình Phương thức bán | Một vòng đời Sản phẩm; Phương thức bán chỉ bật/tắt; `active` cần ít nhất một Phương thức bán hợp lệ. Giá từ lưu trên May đo, chỉ hiển thị. Cân nặng cần để Hàng có sẵn hợp lệ khi đăng bán; bản Nháp được bổ sung sau (ADR 0019, BR-CAT-05, 06, 08, 20, 21, 28) |
| 09 | Sản phẩm chỉ có May đo trên web | Hiện trong danh sách, tìm kiếm, bán chạy; bị loại khi lọc size/màu; lọc và sắp xếp giá dùng Giá từ. Response có khối `readyToWear` và `bespoke` (BR-CAT-27, US-101 AC4, US-102 AC6) |
| 11 | Contract và migration | Breaking Change (tăng minor), không giữ trường cũ. Migration bật Hàng có sẵn cho mọi Sản phẩm cũ, để trống Loại trang phục và Phom, không đổi trạng thái. Chia thành Ticket 79–84; Ticket thứ 7 (gắn mẫu vào Yêu cầu tư vấn) chờ Ticket 4 và map `consultation-request` của workspace |

Bổ sung ngày 2026-12-12: lưu Nháp (BR-CAT-28), tối thiểu 3 ảnh khi đăng bán (BR-CAT-29), cây Danh mục (BR-CAT-30), Nhóm giới thiệu thuộc giai đoạn sau (BR-CAT-31) và chỉ gán Danh mục lá (BR-CAT-32–32.2). Quy tắc đầy đủ ở `04-business-rules.md`; diễn tiến ở [báo cáo Category](../../../reports/module/2026-12-12-category-module-report.md). Chưa tạo Danh mục chính theo dịp (Cưới, Công sở); Giới tính và Phương thức bán vẫn tách khỏi Danh mục. Muốn chuyển nhánh có Sản phẩm, Admin chuẩn bị lá đích ở nơi khác, gán lại Sản phẩm rồi mới chuyển. Triển khai: Ticket 79–81, 83, [118](../../tasks/done/118-category-tree-leaf-only.md) và [120](../../tasks/done/120-default-category-tree-seed.md) (seed năm nhóm BR-CAT-30, một cấp, chủ dự án chọn ngày 2026-12-17).

## Still open
