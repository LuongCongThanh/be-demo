# GHN: mã trạng thái, payload webhook, tra theo Mã đơn (truy cập 2026-12-24)

Nguồn: developer.ghn.vn/en/docs/master-data/order-status, /webhook/callback-order-status, /order/info-by-client-code, /order/info.

## Mã trạng thái (24; [cuối] = cột Final)

ready_to_pick, picking, money_collect_picking, picked, storing, sorting, transporting, delivering,
money_collect_delivering, delivered [cuối], delivery_fail, waiting_to_return, return, return_transporting,
return_sorting, returning, return_fail, returned [cuối], cancel [cuối], exception [cuối], lost [cuối],
damage [cuối], scrap [cuối]. `delivery_fail`, `return_fail` không phải trạng thái cuối.

## Webhook

- `POST` JSON tới URL đăng ký; non-2xx/timeout được thử lại; 4xx trừ 408/429 bị bỏ; timeout mặc định 5 s.
- Trường: ShopID, Time, OrderCode, **ClientOrderCode** ("Your own order code"), Type, Description, Status, Reason,
  ReasonCode, CODAmount, CODTransferDate, Weight, …, Fee, TotalFee, Warehouse, ShipperName, ShipperPhone, PodURL.
- Type: create, switch_status, update_weight, update_cod, update_fee, update_payment_type, cod, update_partial_return.
- Xác thực: chỉ "**Custom headers** — if your endpoint needs an auth token or routing metadata" (Developer Portal →
  Webhook configuration → Order). Không có chữ ký/HMAC.
- Khử trùng lặp gợi ý: `OrderCode` + `Type` + `Time`. FIFO theo đơn; callback lỗi chặn callback sau của cùng đơn.

## Tra theo Mã đơn

`GET /shiip/public-api/v2/shipping-order/detail-by-client-code?client_order_code=<mã>`; header `Token`, `ShopId`.
Lỗi theo trang Order Info: không tồn tại → 400 ("Đơn hàng không tồn tại"); 403 không quyền; 400 không thuộc shop; 500.
Thân JSON của lỗi 400 không được mô tả: xác nhận khi nghiệm thu sandbox.
