# Gap Cây Danh mục mặc định: spec vs dữ liệu đã xác nhận

Seed cây Danh mục mặc định (ticket 118, AC04). Ticket 118 **chưa** seed cây; AC04 được tách sang ticket sau. Vui lòng trả lời cột **Xác nhận** (phương án **in đậm** là khuyến nghị).

Nguồn đã đối chiếu (bản lưu khi làm ticket, 2026-12-14):

- Ticket 118: Cây Danh mục mặc định và chỉ gán Sản phẩm vào Danh mục lá (sha eb1e664662ba)
- BR-CAT-30, `docs/canonical/business/04-business-rules.md` (sha 690dab6c0e1f)
- Báo cáo Category 2026-12-12, dòng 351: "Đang chờ xác nhận phạm vi"

| Gap | Spec | Design | Service | Built | Confirm |
| --- | --- | --- | --- | --- | --- |
| **G1. Thiếu danh sách nhóm đã xác nhận**<br>cần quyết định · chủ dự án / PO | AC04: "Seed mặc định khớp danh sách nhóm đã xác nhận"; BR-CAT-30: chỉ nhóm cửa hàng thực bán | — | — | Chưa seed (spec Q7) | Danh sách nhóm cấp 1 (và cấp con, nếu có) cửa hàng thực bán là gì?<br>a) **Liệt kê tên + cấp con; ticket sau seed đúng danh sách, upsert theo slug**<br>b) Dùng 5 nhóm BR-CAT-30 (Bộ vest, Áo, Quần, Giày, Phụ kiện), một cấp<br>Answer: |

## Answers (—, —)

| Gap | Answer | Status |
| --- | --- | --- |
