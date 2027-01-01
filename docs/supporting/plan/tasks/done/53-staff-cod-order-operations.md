---
status: done
pr: #340
blocked-by:
  - 94-two-fixed-roles
  - 27-inventory-availability
  - 28-cod-checkout
  - 41-migrate-inventory
  - 51-order-stock-movements-and-inventory-history
---

# Staff xử lý đơn COD cơ bản

## Yêu cầu

**What to build:** Staff xem, xác nhận, đưa vào Đang đóng gói và huỷ đơn COD qua Back-office, không cần GHN. Đơn COD dừng ở Đang đóng gói cho tới khi [33-staff-order-operations](33-staff-order-operations.md) thêm Bàn giao.

**Blocked by:** 94-two-fixed-roles, 27-inventory-availability, 28-cod-checkout, 41-migrate-inventory, 51-order-stock-movements-and-inventory-history

**Nguồn:** tách từ task 33, vì task 33 bị chặn bởi 32-ghn-fulfillment và 52-after-delivery-rules-design.

### Quyết định đã chốt (2026-12-02)

Ticket 03 "Xử lý chỗ thiếu của Tier 1":

- **Dòng danh sách:** Mã đơn, thời điểm đặt, tên và số điện thoại Buyer, tổng, trạng thái, phương thức thanh toán.
- **Chi tiết đơn:** Order line với snapshot giá và phân bổ Voucher theo dòng (ADR 0012); subtotal, giảm giá, phí ship, tổng; Buyer và địa chỉ giao hàng; phương thức thanh toán; lịch sử trạng thái (từ → đến, thời gian, người thực hiện, lý do); `allowedActions[]`.
- **Xác nhận hàng loạt:** một request nhận danh sách id đơn, trả kết quả riêng từng đơn; đơn sai trạng thái báo lỗi riêng, không làm fail cả lô.
- **Quyền:** thêm `OPERATIONS_ORDER_VIEW` (danh sách, chi tiết) và `OPERATIONS_ORDER_MANAGE` (xác nhận, đóng gói, huỷ). Hằng số Quyền của Vai trò Quản lý shop (`STAFF`, Ticket 94) có cả hai, theo `docs/canonical/business/02-actors-permissions.md`.
- Tên người thực hiện trong lịch sử trạng thái lấy qua service public của `user-profile`, module sở hữu cột họ tên (ADR 0023; chiều `ordering → user-profile` ở `01-system.md` §8). `UserProfileModule` hiện chưa export service nào; Ticket này thêm `UserProfileService` công khai.

### Phạm vi

- [x] Danh sách đơn cho Staff: lọc theo trạng thái, phương thức thanh toán, khoảng ngày; tìm theo Mã đơn hoặc số điện thoại; lọc theo `customerId` (đơn đã gắn với một Khách hàng, để màn hình chi tiết Khách hàng của CMS và Backend Ticket 101 dùng); cột như "Quyết định đã chốt"; Quyền `OPERATIONS_ORDER_VIEW` (US-601 AC1).
- [x] Chi tiết đơn với các field ở "Quyết định đã chốt", có `allowedActions[]` do Backend tính theo trạng thái đơn và Quyền của người gọi; consumer không tự suy ra thao tác.
- [x] Staff chuyển Chờ xác nhận → Đã xác nhận → Đang đóng gói, từng đơn hoặc hàng loạt (T6, T8; US-602 AC1, AC2); hàng loạt là một request trả kết quả từng đơn.
- [x] Chi tiết đơn COD hiện số đơn Hoàn hàng trước đây của cùng số điện thoại; không chặn xác nhận (BR-ORD-11; US-602 AC3).
- [x] Staff huỷ đơn COD ở Chờ xác nhận, Đã xác nhận hoặc Đang đóng gói với lý do bắt buộc (T7, T9; US-604 AC1): trả Hàng chờ xuất về Tồn kho kèm movement, trả lượt Voucher, huỷ khoản thu COD (BR-ORD-05).
- [x] Mỗi thao tác ghi audit gồm người thực hiện và giá trị trước/sau.
- [x] Thao tác lặp hoặc đồng thời trên cùng đơn không chuyển trạng thái hai lần và không trả tồn/lượt Voucher hai lần.

### Ngoài phạm vi

- Bàn giao, Vận đơn, Cờ cần xử lý, điều kiện "không có Vận đơn đang được tạo" của T9, Hoàn tất sau 7 ngày: task 33.
- Huỷ đơn đã thanh toán online và yêu cầu Hoàn tiền (US-604 AC2): task 31 và 33, sau task 29.
- Email "Đơn đã huỷ": task 35.
- Staff sửa thông tin giao hàng (BR-ORD-10).

## Kết quả

- PR #340. `GET /admin/orders` lọc `status`, `paymentMethod`, `from` (gồm), `to` (không gồm), `q` khớp đúng Mã đơn hoặc SĐT liên hệ, `customerId`; `GET /admin/orders/:id` có `statusHistory` kèm `actorName`, `allowedActions` (rỗng khi thiếu `OPERATIONS_ORDER_MANAGE`), `previousReturnedToSenderCount` cho đơn COD (đơn online `null`). Quyền mới `OPERATIONS_ORDER_VIEW`, `OPERATIONS_ORDER_MANAGE` cho Staff và Admin.
- `POST /admin/orders/:id/confirm` (T6), `/:id/start-packing` (T8), `/:id/cancel` (T7, T9, `reason` 1–500 ký tự) và hàng loạt `POST /admin/orders/confirm`, `/start-packing` với `{ orderIds }` (1–100 UUID, mỗi đơn một giao dịch và một kết quả). Chỉ đơn COD; đơn online và trạng thái sai trả 409 `invalid_transition`.
- Huỷ trả Hàng chờ xuất kèm `CANCEL_RESTOCK` mang id Staff và trả lượt Voucher đúng một lần, kể cả khi đồng thời; chưa có `cod_collections` nên không có khoản thu COD để huỷ. Mỗi chuyển ghi `order_status_histories` và audit `order.confirm`/`order.start-packing`/`order.cancel`.
- `UserProfileService` đã có từ Ticket 51; `checkout` gọi `fullNamesOf` (chiều `checkout → user-profile` ghi vào quy ước kiến trúc module). Không có migration.
- Kiểm: unit 902/902, e2e 584 passed / 2 skipped, TC-SORD-001..009. Báo cáo giao Ticket: `.delivery/tickets/53-staff-cod-order-operations/`.

Còn lại:

- Bàn giao, Vận đơn, Cờ, sửa liên hệ (BR-ORD-10), T14: [Ticket 33](33-staff-order-operations.md). Chuyển của Staff trên đơn online: sau Ticket 29; huỷ online: Ticket 106.
- Email "Đơn đã huỷ": Ticket 35.
