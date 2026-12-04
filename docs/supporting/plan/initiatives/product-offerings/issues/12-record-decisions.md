Type: task
Status: resolved
Blocked by: 01, 02, 03, 04, 05, 06, 07, 09, 11

## Question

Ghi các quyết định đã chốt vào nguồn sự thật để chuyển sang bước 2 của Ticket flow.

- Thêm thuật ngữ vào `GLOSSARY.md` của Backend (bảng "Thuật ngữ" của đề xuất, sửa theo các ticket trên).
- Viết ADR cho mô hình Phương thức bán (ticket 03) và Bộ vest trong Giỏ hàng, Đơn hàng (ticket 04).
- Sửa `04-business-rules.md`, `03-user-stories.md`, `06-compliance.md` theo kết quả.
- Cập nhật đề xuất Backend hoặc chuyển nó vào lưu trữ; đề nghị Work Item cho Phase trong workspace.

## Answer

Ghi trong PR này: thuật ngữ vào `GLOSSARY.md`; ADR 0019 và 0020; BR-CAT-01, 02, 04, 05, 06, 08, 14 sửa và BR-CAT-20..27 mới trong `04-business-rules.md`; US-101, 102, 104, 802, 803 sửa và US-806..808 mới trong `03-user-stories.md`; `roadmap.md` cập nhật. `06-compliance.md` không đổi ở đây: dữ liệu cá nhân của Yêu cầu tư vấn do map `consultation-request` của workspace sửa. Bước tiếp theo: Work Item vào Phase ở workspace, rồi viết Ticket theo ticket 11.
