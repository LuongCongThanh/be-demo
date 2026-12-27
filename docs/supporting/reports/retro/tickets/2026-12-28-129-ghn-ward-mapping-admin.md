# Ticket retro: 129-ghn-ward-mapping-admin

| Mode | Slices | Delivery target | Spec → publish          | Batch |
| ---- | ------ | --------------- | ----------------------- | ----- |
| full | 2      | pr              | 2026-12-28 → 2026-12-28 | none  |

## Went well

- Đọc tài liệu danh mục GHN trước khi viết spec cho thấy `extension_names`, trang 200 dòng và `data: null`, nên hàm khớp tên và adapter không phải làm lại.
- Chạy thử lệnh đồng bộ bản build với máy chủ GHN giả qua HTTP kiểm được cả đường cấu hình và mã thoát mà unit test không chạm tới.
- Đặt route ở `checkout` ngay từ spec tránh kéo `AuthModule` vào worker (bài học của Ticket 32).

## Rework

| #   | What went wrong                                                                  | Cost (retries, review rounds, hook blocks, repairs) | Cause                                                                             | Possible prevention                                                      |
| --- | -------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1   | Gate S2 đỏ ở bước scope: plan thiếu `shipment-event-application.service.spec.ts` | 1 lần sửa plan                                      | Thêm hàm vào port `OrderFlagRepository` làm fake ở spec khác không biên dịch được | Khi thêm hàm vào port, tìm mọi lớp kế thừa port đó và ghi vào plan trước |

## User corrections

- none

## Waits

- none
