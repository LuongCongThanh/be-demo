---
status: todo
pr:
blocked-by:
  - 94-two-fixed-roles
  - 27-inventory-availability
  - 28-cod-checkout
  - 41-migrate-inventory
  - 51-order-stock-movements
---

# Staff xử lý đơn COD cơ bản

## Yêu cầu

**What to build:** Staff xem, xác nhận, đưa vào Đang đóng gói và huỷ đơn COD qua Back-office, không cần GHN. Đơn COD dừng ở Đang đóng gói cho tới khi [33-staff-order-operations](33-staff-order-operations.md) thêm Bàn giao.

**Blocked by:** 94-two-fixed-roles, 27-inventory-availability, 28-cod-checkout, 41-migrate-inventory, 51-order-stock-movements

**Nguồn:** tách từ task 33, vì task 33 bị chặn bởi 32-ghn-fulfillment và 52-after-delivery-rules-design. Kế hoạch phát hành của workspace cần luồng này ở Phase 2 (`fashion-store/docs/business-implementation/phases/phase-2.md`).

### Quyết định đã chốt (2026-12-02)

Ticket 03 "Xử lý chỗ thiếu của Tier 1" của Initiative `phase-0-decisions` trong workspace (`docs/plan/initiatives/phase-0-decisions/issues/03-tier1-gaps.md`), theo nhu cầu ở cms `docs/supporting/plan/tasks/todo/05-three-repo-restructure/issues/07-tier1-contract-needs.md`:

- **Dòng danh sách:** Mã đơn, thời điểm đặt, tên và số điện thoại Buyer, tổng, trạng thái, phương thức thanh toán.
- **Chi tiết đơn:** Order line với snapshot giá và phân bổ Voucher theo dòng (ADR 0012); subtotal, giảm giá, phí ship, tổng; Buyer và địa chỉ giao hàng; phương thức thanh toán; lịch sử trạng thái (từ → đến, thời gian, người thực hiện, lý do); `allowedActions[]`.
- **Xác nhận hàng loạt:** một request nhận danh sách id đơn, trả kết quả riêng từng đơn; đơn sai trạng thái báo lỗi riêng, không làm fail cả lô.
- **Quyền:** thêm `OPERATIONS_ORDER_VIEW` (danh sách, chi tiết) và `OPERATIONS_ORDER_MANAGE` (xác nhận, đóng gói, huỷ). Hằng số Quyền của Vai trò Quản lý shop (`STAFF`, Ticket 94) có cả hai, theo `docs/canonical/business/02-actors-permissions.md`.
- Tên người thực hiện trong lịch sử trạng thái lấy qua service public của `user-profile`, module sở hữu cột họ tên (ADR 0023; chiều `ordering → user-profile` ở `02-modules.md` §3). `UserProfileModule` hiện chưa export service nào; Ticket này thêm `UserProfileService` công khai.

### Phạm vi

- [ ] Danh sách đơn cho Staff: lọc theo trạng thái, phương thức thanh toán, khoảng ngày; tìm theo Mã đơn hoặc số điện thoại; lọc theo `customerId` (đơn đã gắn với một Khách hàng, để màn hình chi tiết Khách hàng của CMS Ticket 16 và Backend Ticket 101 dùng); cột như "Quyết định đã chốt"; Quyền `OPERATIONS_ORDER_VIEW` (US-601 AC1).
- [ ] Chi tiết đơn với các field ở "Quyết định đã chốt", có `allowedActions[]` do Backend tính theo trạng thái đơn và Quyền của người gọi; consumer không tự suy ra thao tác.
- [ ] Staff chuyển Chờ xác nhận → Đã xác nhận → Đang đóng gói, từng đơn hoặc hàng loạt (T6, T8; US-602 AC1, AC2); hàng loạt là một request trả kết quả từng đơn.
- [ ] Chi tiết đơn COD hiện số đơn Hoàn hàng trước đây của cùng số điện thoại; không chặn xác nhận (BR-ORD-11; US-602 AC3).
- [ ] Staff huỷ đơn COD ở Chờ xác nhận, Đã xác nhận hoặc Đang đóng gói với lý do bắt buộc (T7, T9; US-604 AC1): trả Hàng chờ xuất về Tồn kho kèm movement, trả lượt Voucher, huỷ khoản thu COD (BR-ORD-05).
- [ ] Mỗi thao tác ghi audit gồm người thực hiện và giá trị trước/sau.
- [ ] Thao tác lặp hoặc đồng thời trên cùng đơn không chuyển trạng thái hai lần và không trả tồn/lượt Voucher hai lần.

### Ngoài phạm vi

- Bàn giao, Vận đơn, Cờ cần xử lý, điều kiện "không có Vận đơn đang được tạo" của T9, Hoàn tất sau 7 ngày: task 33.
- Huỷ đơn đã thanh toán online và yêu cầu Hoàn tiền (US-604 AC2): task 31 và 33, sau task 29.
- Email "Đơn đã huỷ": task 35.
- Staff sửa thông tin giao hàng (BR-ORD-10).
