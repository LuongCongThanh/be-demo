# Map quyết định: Hàng có sẵn và May đo

## Destination

Chốt mọi quyết định còn mở trong [đề xuất Backend](../../roadmap.md) để viết được Ticket triển khai cho Sản phẩm bán Hàng có sẵn, May đo hoặc cả hai. Kết quả là `GLOSSARY.md` có thuật ngữ mới, ADR cho các quyết định khó đảo ngược, quy tắc và user story đã sửa, Work Item trong Phase của workspace, và Ticket trong `tasks/todo/`.

## Notes

- Đây là bước 1 (Chốt quyết định) của [Ticket flow](../../../../agents/ticket-flow.md). Chưa ticket nào ở đây cho phép bắt đầu code.
- Nguồn nghiệp vụ: [đề xuất Backend](../../roadmap.md) (quyết định D1–D14) và [nghiên cứu nghiệp vụ may bộ vest](https://github.com/LuongCongThanh/fe-ecommerce-nike-style/blob/dev/docs/supporting/research/suit-tailoring-domain.md) của Storefront. Quyết định ghi "NC" trong đề xuất đã chốt với cửa hàng; chỉ mở lại khi mâu thuẫn với miền Backend.
- Thuật ngữ theo bảng "Thuật ngữ" của đề xuất cho tới khi vào `GLOSSARY.md` (ticket 12).
- Cách làm ticket: [issue-tracker.md](../../../../agents/issue-tracker.md), mục Wayfinding operations.

## Decisions so far

- [Sơ mi bán theo Phương thức bán nào](issues/01-shirt-offering.md): cả hai; May đo sơ mi có Vải & màu, Phom, Kiểu cổ.
- [Phom và Giới tính của Hàng có sẵn](issues/02-ready-to-wear-fit-and-gender.md): Loại trang phục là danh sách cố định; một Phom mỗi Sản phẩm Hàng có sẵn; đồ vest chỉ Nam hoặc Nữ.
- [Mô hình Phương thức bán](issues/03-offering-model-and-publish-rule.md): một vòng đời Sản phẩm, Phương thức bán bật/tắt (ADR 0019).
- [Bộ vest trong Giỏ hàng và Đơn hàng](issues/04-suit-in-cart-and-order.md): Bộ vest là Sản phẩm liên kết các món; giỏ và đơn chỉ có Biến thể (ADR 0020).
- [Tồn kho, Đổi trả, Hoàn tiền của Bộ vest](issues/05-suit-inventory-returns-refunds.md): theo luật hiện có của từng Biến thể.
- [Bảng số đo](issues/06-size-chart.md): theo Loại trang phục × Giới tính, số đo cơ thể, Admin quản lý.
- [Vải và tuỳ chọn May đo](issues/07-fabric-and-bespoke-options.md): Vải hiện/ẩn với màu và ảnh; Kiểu ve, Kiểu cổ do Admin quản lý.
- [Sản phẩm chỉ có May đo trên Storefront](issues/09-bespoke-only-on-storefront.md): hiện trong danh sách, loại khi lọc size/màu, lọc giá theo Giá từ.
- [Contract và migration](issues/11-contract-and-migration.md): Breaking Change; migrate bật Hàng có sẵn cho Sản phẩm cũ; bảy Ticket Backend.
- [Ghi quyết định](issues/12-record-decisions.md): GLOSSARY, ADR 0019–0020, BR-CAT-20..27, US-806..808.

## Not yet specified

- Phase 2 của workspace (Feature F24, F25). Ticket 1–6 của ticket 11 là nhiệm vụ 79–84; Ticket 7 viết sau khi ticket 08 xong.
- Ticket 08 (gắn mẫu vào Yêu cầu tư vấn) chờ map `consultation-request` của workspace; ticket 10 (đối chiếu luật dữ liệu cá nhân) là việc tuân thủ chung, không chặn map này.
- Hồ sơ Số đo, lần đo, lần thử và tiến độ đơn May đo: giai đoạn sau, chờ luật sư kết luận Số đo có là dữ liệu nhạy cảm không.

## Out of scope

- Giao diện CMS, Storefront và người mẫu 3D.
- Đặt cọc, checkout hay Thanh toán trực tuyến cho May đo.
- Chân váy cho Bộ vest nữ.
