# 88-inventory-reservation-rows: Giữ hàng bằng bản ghi `inventory_reservations`, bỏ bộ đếm `reserved_quantity` — Spec

|  |  |
| --- | --- |
| Ticket | [88](../../../docs/supporting/plan/tasks/todo/88-inventory-reservation-rows.md) |
| Linked docs | ADR 0003, `04-data-flows.md` §2–3, `11-database.md` §4.5/§5.2/§7, `modules/inventory.md` §3/§5/§7, `modules/ordering.md` §8, BR-INV-02/05/06, map COD quyết định 15 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

Theo ADR 0003, Giữ hàng là bản ghi `inventory_reservations` có hạn, không phải bộ đếm `reserved_quantity` (bộ đếm luôn 0, chưa ai tăng giảm). Module `inventory` thêm `reserve`, `convertReservations`, `releaseReservations` chạy trong transaction của caller, và tính Số lượng bán được từ bản ghi. Ticket 29 sẽ gọi các hàm này; ticket này không có caller sản xuất mới, COD giữ nguyên hành vi. Giao lần đầu, không có commit trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Migration tạo `inventory_reservations` và bỏ ba cột bộ đếm; `prisma migrate diff` sạch | local | — | bảng, enum trạng thái, partial UK active, IX `(status, expires_at)`, CHECK `quantity > 0` | prisma | — |
| AC02 | Số lượng bán được = `inventory.quantity` − tổng Giữ hàng `active` có `expires_at > clock_timestamp()` | local | — | `getAvailability`, lọc `availableBelow`, tổng quan Tồn kho | inventory | — |
| AC03 | `reserve(orderId, lines, expiresAt)`: khoá theo `variant_id` tăng dần, thiếu hàng → lỗi kèm Biến thể thiếu; hai request giữ món cuối: đúng một thành công | local | — | hàm service + repository, race test | inventory | — |
| AC04 | `convertReservations(orderId)`: đổi có điều kiện, trừ Tồn kho, ghi Hàng chờ xuất; số dòng lệch → kết quả "thua" | local | — | hàm service + repository | inventory | — |
| AC05 | `releaseReservations(orderId, reason)`: `active → released/expired`; chuyển đổi và hết hạn cùng lúc: đúng một bên thắng | local | — | hàm service + repository, race test | inventory | — |
| AC06 | `GET /admin/inventory/:variantId` giữ trường `reservedQuantity`, tính từ tổng Giữ hàng `active` còn hạn | local | — | admin inventory detail + list (Q1) | inventory admin | — |
| AC07 | Bỏ `reservedQuantity` khỏi `CheckoutLine`; fingerprint Tính thử không đổi; đặt đơn COD không đổi; response Checkout và Swagger diff rỗng | local | — | model, calculator, mapper | checkout | — |
| AC08 | grep chỉ còn trường `reservedQuantity` của response Tồn kho; sửa fixture, seed và test | local | — | seed, fixture, spec | prisma, test | — |
| AC09 | Sửa tài liệu ADR 0003, 04-data-flows §2, modules/inventory.md §3, 11-database §7 | local | — | tài liệu canonical (Q3, Q4) | docs | — |

To code: AC01–AC09. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /admin/inventory/:variantId`, `POST /admin/inventory/:variantId/adjust` | changed (nội bộ) | không đổi hình dạng; `reservedQuantity` tính từ bản ghi | AC06 |
| `GET /admin/inventory` | changed (nội bộ) | không đổi hình dạng; `reservedQuantity` và `availableBelow` tính từ bản ghi (Q1) | AC02, AC06 |
| Checkout (Tính thử, đặt đơn COD) | unchanged | response không đổi | AC07 |

New errors to handle: `ConflictError` thiếu hàng ở `reserve`, kèm danh sách `{ variantId, available }` (Q5). Không có caller HTTP mới.

## 4. Screens / modules

- `inventory`: model `InventoryReservation`, repository (tạo, đổi trạng thái có điều kiện, tổng active còn hạn), `InventoryService` ba hàm mới, `getAvailability`/`AdminInventoryService`/tổng quan tính từ bản ghi.
- `checkout`: bỏ `CheckoutLine.reservedQuantity`; `PlaceCodOrderService` vẫn gọi `commitStockForOrder`.
- Prisma: bảng `inventory_reservations`, enum `InventoryReservationStatus`, migration SQL tay cho partial UK và CHECK.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC02, AC06 | List `GET /admin/inventory` cũng có `reservedQuantity` và lọc `availableBelow` | A giữ cả list và detail, tính từ bản ghi; B chỉ detail | A: tiêu chí grep giữ "trường của response Tồn kho"; AC07 đòi Swagger diff rỗng | A | ticket Tiêu chí hoàn tất | no |
| Q2 | AC07 | `CheckoutLine.reservedQuantity` | A bỏ hẳn (kèm `VariantAvailability.reservedQuantity` nếu không ai đọc); B thay bằng số mới | A: không ai đọc, mapper và fingerprint đã loại trường này | A | ticket Việc cần làm (phương án đầu) | no |
| Q3 | AC09 | Tài liệu khác còn mô tả bộ đếm (`11-database` §4.5, `ordering.md`) | A sửa cả các chỗ đó; B chỉ mục ticket nêu | A: người dùng chốt 2026-12-07 "code theo ADR"; sửa thiếu thì tài liệu tự mâu thuẫn | A | ticket Nguồn (user 2026-12-07) | no |
| Q4 | AC03–AC05, AC09 | Tên hàm khác `modules/inventory.md` §3 | — | Dùng tên ticket, sửa §3; `expired → converted` (tiền về muộn) để Ticket 29 | như đề xuất | ticket Hành vi mong đợi; 04-data-flows §3 | no |
| Q5 | AC03 | Nội dung lỗi thiếu hàng | A `variantId` + Số lượng bán được còn lại; B chỉ `variantId` | A: BR-INV-06 đòi báo còn bao nhiêu; giữ lớp `ConflictError` | A | BR-INV-06 | no |
| Q6 | AC02 | Property-based cho BR-INV-02 cần `fast-check` (chưa có) | A thêm devDependency; B unit dạng bảng | B: không thêm dependency khi chưa được duyệt; ghi khoảng trống vào report | B | default: scope = ACs (dependency mới cần người dùng) | no |
| Q7 | AC01 | `onDelete` của FK | — | `order_id → orders` RESTRICT; `variant_id → product_variants` RESTRICT như `inventory_movements` | như đề xuất | 11-database §4.5; default: sibling (`InventoryMovement`) | no |
| Q8 | AC04 | Hình dạng kết quả "thua" | — | Trả `{ converted: true }` hoặc `{ converted: false }`, không ném lỗi; không trừ kho khi thua | như đề xuất | 04-data-flows §3 (caller xử lý) | no |
| Q9 | AC03 | Hằng số 15 phút | — | Không thêm; `expiresAt` do caller truyền (Ticket 86 chưa merge) | như đề xuất | ticket Hành vi mong đợi | no |
| Q10 | AC02, AC04 | DB ở máy TimeZone Asia/Bangkok: adapter-pg ghi timestamptz không kèm offset, `expires_at` lệch so với `clock_timestamp()` | A ép phiên UTC trong PrismaService; B ALTER DATABASE test; C so hạn bằng giờ app | A: một chỗ, mọi môi trường giống CI (postgres UTC), không đổi SQL hạn | Ép phiên DB TimeZone=UTC trong PrismaService (options `-c TimeZone=UTC`) | user, 2026-12-22 (verify) | no |

New glossary terms: none (Giữ hàng, Số lượng bán được, Hàng chờ xuất đã có).

## 7. Source change history

—
