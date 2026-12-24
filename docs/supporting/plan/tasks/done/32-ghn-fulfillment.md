---
status: done
pr: #360
blocked-by:
  - 28-cod-checkout
  - 125-transactional-outbox
  - 126-cod-receivables
  - 127-administrative-units-api
---

# Bàn giao và tạo Vận đơn GHN

## Yêu cầu

**What to build:** Staff bàn giao đơn đang đóng gói; hệ thống tạo Vận đơn GHN nền, idempotent, rồi chuyển đơn sang ĐANG GIAO (T10). Tạo thất bại thì đơn ở lại ĐANG ĐÓNG GÓI và có Cờ.

**Blocked by:** 28-cod-checkout, 125-transactional-outbox, 126-cod-receivables, 127-administrative-units-api

> Sửa 2026-12-23 ([map COD](../../initiatives/five-day-cod-slice/map.md), quyết định 16–19): bỏ phụ thuộc 29. GHN xử lý được đơn COD mà không cần thanh toán online; đơn online đi cùng luồng này khi 29 xong. Tạo Vận đơn chạy nền qua outbox của 125.
>
> Sửa 2026-12-24 (người dùng chốt khi bắt đầu giao): tách Ticket 32 thành bốn. Webhook, polling, T11/T12 và sự cố vận chuyển sang [Ticket 128](../todo/128-ghn-status-reconciliation.md). Màn Admin ánh xạ phường sang GHN (US-1004) sang [Ticket 129](../todo/129-ghn-ward-mapping-admin.md). Phí ship GHN thời gian thực (BR-SHP-01/02) sang [Ticket 130](../todo/130-ghn-live-shipping-fee.md). Vận đơn gửi địa chỉ 2 cấp (`is_new_to_address`, tên phường và tỉnh từ danh mục của 127) theo [tài liệu tạo đơn của GHN](https://developer.ghn.vn/en/docs/order/create), nên 32 không tạo `ghn_ward_mappings`. Bảng này thuộc 129, bắt buộc trước 130 vì API tính phí cần ID phường của GHN (sửa 2026-12-24 khi xem lại PR #359). Route bàn giao, T10 và mục 4.5 thuộc 32, không còn thuộc [Ticket 33](../todo/33-staff-order-operations.md).

**Nghiên cứu:** [giới hạn webhook và đối soát GHN](../../../research/ghn-reconciliation-limits.md) (lịch retry, thứ tự theo OrderCode, 4xx không retry).

- [x] Tạo bảng `order_flags` (thuộc `ordering`, [11-database.md](../../../../canonical/architecture/11-database.md)) vì đây là Ticket đầu tiên gắn Cờ; 33 lọc và gỡ Cờ, 29 dùng lại.
- [x] Tạo bảng `shipments` (thuộc `fulfillment`, [11-database.md](../../../../canonical/architecture/11-database.md)).
- [x] Staff bàn giao đơn ở ĐANG ĐÓNG GÓI (`POST /admin/orders/:id/hand-over`); Vận đơn GHN tạo nền qua outbox, mã `client_order_code` là Mã đơn, COD thu hộ là Tổng tiền với đơn COD (BR-SHP-05, BR-SHP-07).
- [x] Tạo Vận đơn xong thì T10: đơn sang ĐANG GIAO và xoá Hàng chờ xuất trong cùng giao dịch (BR-INV-10).
- [x] Tạo thất bại giữ đơn ở ĐANG ĐÓNG GÓI và gắn Cờ `shipment_creation_failed`, `details` ghi lỗi GHN trả về; GHN timeout để Vận đơn ở `creation_unknown` cho Ticket 128 chốt.
- [x] Bàn giao lại dùng lại Vận đơn đã tạo thay vì tạo vận đơn trùng.
- [x] Huỷ đơn (T9) bị từ chối khi Vận đơn đang `creating` hoặc `creation_unknown`; GHN tạo xong cho đơn đã huỷ thì hệ thống tự huỷ Vận đơn ([05-order-lifecycle.md](../../../../canonical/business/05-order-lifecycle.md) mục 4.5).

## Kế hoạch

Spec và plan: `.delivery/tickets/32-ghn-fulfillment/`. Hai lát: (1) bảng `order_flags`, `shipments`, adapter GHN, route bàn giao, consumer trong worker và T10; (2) guard T9, Cờ khi tạo thất bại hoặc tạo cho đơn đã huỷ, và tài liệu theo code.

## Kết quả

- PR #360. Migration `20261224120000_order_flags_shipments`: bảng `order_flags` (thuộc `checkout`) và `shipments` (thuộc `fulfillment`), enum `OrderFlagType`, `ShipmentStatus`, partial index Cờ chưa gỡ, CHECK tiền và mã GHN.
- `POST /admin/orders/:id/hand-over` trả 202, đơn vẫn `PACKING`; 409 `invalid_transition` hoặc `shipment_in_progress`. Worker (`CheckoutWorkerModule`) tạo Vận đơn qua outbox `fulfillment.handover-requested`, rồi T10 actor `SYSTEM` và `inventory.clearAwaitingDispatch` trong một giao dịch; phát `fulfillment.shipment-created`.
- GHN từ chối (4xx trừ 408/429): đơn giữ `PACKING`, một Cờ `shipment_creation_failed`. Timeout, 5xx, 408, 429: Vận đơn `creation_unknown`, outbox thử lại; Đối soát ở Ticket 128.
- Huỷ khi Vận đơn đang tạo: 409 `shipment_creation_pending`. Vận đơn tạo xong cho đơn đã huỷ: huỷ ở GHN và Cờ `shipment_exception`.
- Biến `GHN_API_URL`, `GHN_TOKEN`, `GHN_SHOP_ID`, `GHN_TIMEOUT`, `GHN_REQUIRED_NOTE`. Chưa gọi GHN thật: tên phường/tỉnh theo danh mục GHN và kích thước gói từ 20 kg chờ nghiệm thu sandbox.
- Kiểm tra: unit 1212/1212; e2e 728/728 (TC-SHP-001..013 của Ticket).
