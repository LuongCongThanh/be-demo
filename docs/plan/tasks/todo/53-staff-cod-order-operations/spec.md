---
status: todo
pr:
blocked-by:
  - 17-access-admin-api
  - 27-inventory-availability
  - 28-cod-checkout
  - 41-migrate-inventory
  - 51-order-stock-movements
---

# Staff xử lý đơn COD cơ bản

**What to build:** Staff xem, xác nhận, đưa vào Đang đóng gói và huỷ đơn COD qua Back-office, không cần GHN. Đơn COD dừng ở Đang đóng gói cho tới khi [33-staff-order-operations](../33-staff-order-operations/spec.md) thêm Bàn giao.

**Blocked by:** 17-access-admin-api, 27-inventory-availability, 28-cod-checkout, 41-migrate-inventory, 51-order-stock-movements

**Nguồn:** tách từ task 33, vì task 33 bị chặn bởi 32-ghn-fulfillment và 52-after-delivery-rules-design. Kế hoạch phát hành của workspace cần luồng này ở Phase 2 (`fashion-store/docs/business-implementation/phases/phase-2.md`).

## Phạm vi

- [ ] Danh sách đơn cho Staff: lọc theo trạng thái, phương thức thanh toán, khoảng ngày; tìm theo Mã đơn hoặc số điện thoại; quyền truy cập theo RBAC (US-601 AC1).
- [ ] Chi tiết đơn có `allowedActions[]` do Backend tính theo trạng thái đơn và Quyền của người gọi; consumer không tự suy ra thao tác.
- [ ] Staff chuyển Chờ xác nhận → Đã xác nhận → Đang đóng gói, từng đơn hoặc hàng loạt (T6, T8; US-602 AC1, AC2).
- [ ] Chi tiết đơn COD hiện số đơn Hoàn hàng trước đây của cùng số điện thoại; không chặn xác nhận (BR-ORD-11; US-602 AC3).
- [ ] Staff huỷ đơn COD ở Chờ xác nhận, Đã xác nhận hoặc Đang đóng gói với lý do bắt buộc (T7, T9; US-604 AC1): trả Hàng chờ xuất về Tồn kho kèm movement, trả lượt Voucher, huỷ khoản thu COD (BR-ORD-05).
- [ ] Mỗi thao tác ghi audit gồm người thực hiện và giá trị trước/sau.
- [ ] Thao tác lặp hoặc đồng thời trên cùng đơn không chuyển trạng thái hai lần và không trả tồn/lượt Voucher hai lần.

## Ngoài phạm vi

- Bàn giao, Vận đơn, Cờ cần xử lý, điều kiện "không có Vận đơn đang được tạo" của T9, Hoàn tất sau 7 ngày: task 33.
- Huỷ đơn đã thanh toán online và yêu cầu Hoàn tiền (US-604 AC2): task 31 và 33, sau task 29.
- Email "Đơn đã huỷ": task 35.
- Staff sửa thông tin giao hàng (BR-ORD-10).
