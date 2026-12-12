# Map quyết định: Hàng có sẵn và May đo

## Destination

Chốt mọi quyết định còn mở trong đề xuất Backend (`roadmap.md`, đã xoá, xem [archive](../../../archive/README.md)) để viết được Ticket triển khai cho Sản phẩm bán Hàng có sẵn, May đo hoặc cả hai. Kết quả là `GLOSSARY.md` có thuật ngữ mới, ADR cho các quyết định khó đảo ngược, quy tắc và user story đã sửa, Work Item trong Phase của workspace, và Ticket trong `tasks/todo/`.

## Notes

- Đây là bước 1 (Chốt quyết định) của [Ticket flow](../../../../agents/ticket-flow.md). Chưa mục nào ở đây cho phép bắt đầu code.
- Nguồn nghiệp vụ: đề xuất Backend (quyết định D1–D14) và [nghiên cứu nghiệp vụ may bộ vest](https://github.com/LuongCongThanh/fe-ecommerce-nike-style/blob/dev/docs/supporting/research/suit-tailoring-domain.md) của Storefront. Quyết định ghi "NC" trong đề xuất đã chốt với cửa hàng; chỉ mở lại khi mâu thuẫn với miền Backend.
- Câu hỏi con nằm trong `issues/`. Các câu đã chốt (01–07, 09, 11, 12) được gom vào bảng dưới và file gốc đã xoá; toàn văn xem git history, chỉ mục ở [archive](../../../archive/README.md).

## Decisions so far

Mọi quyết định đã ghi vào nguồn sự thật: `GLOSSARY.md`, [ADR 0019](../../../../canonical/adr/0019-product-lifecycle-with-toggled-offerings.md), [ADR 0020](../../../../canonical/adr/0020-suit-links-products-and-cart-holds-only-variants.md), BR-CAT-01, 02, 04, 05, 06, 08, 14, 20..32 và US-101, 102, 104, 801, 802, 803, 806..808.

| #   | Câu hỏi                             | Đã chốt                                                                                                                                                                                                                                                                               |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Sơ mi bán theo Phương thức bán nào  | Cả hai. Sơ mi May đo là món lẻ, không thuộc Bộ vest; tuỳ chọn trên web: Vải & màu, Phom, Kiểu cổ (BR-CAT-22, 25)                                                                                                                                                                      |
| 02  | Phom và Giới tính của Hàng có sẵn   | Loại trang phục là danh sách cố định, tách khỏi Danh mục. Phom có ba giá trị Ôm, Vừa, Rộng; một Phom mỗi Sản phẩm Hàng có sẵn có Loại trang phục (trừ Bộ vest). Có Loại trang phục thì chỉ Nam hoặc Nữ (BR-CAT-14, 22)                                                                |
| 03  | Mô hình Phương thức bán             | Một vòng đời Sản phẩm; Phương thức bán chỉ bật/tắt; `active` cần ít nhất một Phương thức bán hợp lệ. Giá từ lưu trên May đo, chỉ hiển thị. Cân nặng cần để Hàng có sẵn hợp lệ khi đăng bán; bản Nháp được bổ sung sau (ADR 0019, BR-CAT-05, 06, 08, 20, 21, 28)                       |
| 04  | Bộ vest trong Giỏ hàng và Đơn hàng  | Bộ vest là Sản phẩm liên kết Áo vest, Quần âu, tối đa một Gile; giỏ và đơn chỉ có dòng Biến thể, giá bằng tổng, không giảm theo bộ (ADR 0020, BR-CAT-26)                                                                                                                              |
| 05  | Tồn kho, Đổi trả, Hoàn tiền Bộ vest | Theo luật hiện có của từng Biến thể (BR-INV-03..06, BR-REF-06); đổi trả một món lẻ là đổi trả một dòng                                                                                                                                                                                |
| 06  | Bảng số đo                          | Một bảng mỗi Loại trang phục × Giới tính; hàng là size, cột là số đo cơ thể; cm, làm tròn 0,5; Admin quản lý; không theo Phom (BR-CAT-23, US-806)                                                                                                                                     |
| 07  | Vải và tuỳ chọn May đo              | Vải có một màu và ảnh, chỉ hiện/ẩn, không lưu số mét, không có thực thể nhà cung cấp. Kiểu ve, Kiểu cổ do Admin quản lý. Bộ vest May đo một Vải cho cả bộ (BR-CAT-24, 25, US-807)                                                                                                     |
| 09  | Sản phẩm chỉ có May đo trên web     | Hiện trong danh sách, tìm kiếm, bán chạy; bị loại khi lọc size/màu; lọc và sắp xếp giá dùng Giá từ. Response có khối `readyToWear` và `bespoke` (BR-CAT-27, US-101 AC4, US-102 AC6)                                                                                                   |
| 11  | Contract và migration               | Breaking Change (tăng minor), không giữ trường cũ. Migration bật Hàng có sẵn cho mọi Sản phẩm cũ, để trống Loại trang phục và Phom, không đổi trạng thái. Chia thành Ticket 79–84; Ticket thứ 7 (gắn mẫu vào Yêu cầu tư vấn) chờ Ticket 4 và map `consultation-request` của workspace |
| 12  | Ghi quyết định                      | Đã ghi các mục ở đầu phần này                                                                                                                                                                                                                                                         |

Bổ sung ngày 2026-12-12: lưu Nháp (BR-CAT-28), tối thiểu 3 ảnh khi đăng bán (BR-CAT-29), cây Danh mục (BR-CAT-30), Nhóm giới thiệu thuộc giai đoạn sau (BR-CAT-31) và chỉ gán Danh mục lá (BR-CAT-32–32.2). Quy tắc đầy đủ ở `04-business-rules.md`; diễn tiến ở [báo cáo Category](../../../reports/module/2026-12-12-category-module-report.md). Chưa tạo Danh mục chính theo dịp (Cưới, Công sở); Giới tính và Phương thức bán vẫn tách khỏi Danh mục. Muốn chuyển nhánh có Sản phẩm, Admin chuẩn bị lá đích ở nơi khác, gán lại Sản phẩm rồi mới chuyển. Triển khai: Ticket 79–81, 83 và [118](../../tasks/todo/118-category-tree-leaf-only.md); chưa có code.

## Still open

- Category: cần danh sách mặc định chi tiết đối chiếu hàng thực tế trước khi seed. Phạm vi Danh mục, gán lá, xử lý khi đổi cây, lá ẩn và nguyên tắc chuyển tiếp dữ liệu cũ đã chốt ở BR-CAT-30–32.2; chưa triển khai.

- [08. Yêu cầu tư vấn gắn mẫu và tuỳ chọn thế nào](issues/08-consultation-request.md): chờ map `consultation-request` của workspace đóng.
- [10. Đối chiếu luật dữ liệu cá nhân](issues/10-personal-data-law-check.md): việc tuân thủ chung, không chặn map này; nền ở [nghiên cứu nghĩa vụ dữ liệu cá nhân](../../../research/vietnam-data-protection-obligations.md).

## Not yet specified

- Nhóm giới thiệu Luxury/Hàng mới: đã chốt thuộc giai đoạn sau. Tiêu chí, cách chọn thành viên và vòng đời chỉ làm rõ khi mở phạm vi đó.

- Phase 2 của workspace (Feature F24, F25).
- Hồ sơ Số đo, lần đo, lần thử và tiến độ đơn May đo: giai đoạn sau, chờ luật sư kết luận Số đo có là dữ liệu nhạy cảm không.

## Out of scope

- Giao diện CMS, Storefront và người mẫu 3D.
- Đặt cọc, checkout hay Thanh toán trực tuyến cho May đo.
- Chân váy cho Bộ vest nữ.
