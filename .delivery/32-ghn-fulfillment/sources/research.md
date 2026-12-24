# Research: GHN create / cancel / detail-by-client-code (2026-12-24)

Source: official GHN developer docs, read 2026-12-24:
- https://developer.ghn.vn/en/docs/order/create
- https://developer.ghn.vn/en/docs/order/cancel
- https://developer.ghn.vn/en/docs/order/info-by-client-code
- https://developer.ghn.vn/en/docs/order/info

Environments: production `https://online-gateway.ghn.vn`, staging `https://dev-online-gateway.ghn.vn`. Headers `Token`, `ShopId` (int) on every call.

## Create order

`POST /shiip/public-api/v2/shipping-order/create`

- Fields: `to_name`, `to_phone`, `to_address` (≤ 1024), `to_ward_name`, `to_district_name`, `to_province_name`; `weight` (g, ≤ 50000), `length`/`width`/`height` (cm, ≤ 200); `service_type_id` (2 = dưới 20 kg, 5 = từ 20 kg); `payment_type_id` (1 shop trả, 2 người nhận trả); `required_note` (`KHONGCHOXEMHANG`, `CHOXEMHANGKHONGTHU`, `CHOTHUHANG`); `cod_amount` (VND, ≤ 50.000.000, mặc định 0); `client_order_code` (≤ 50, unique per shop); `content` or `items[]` (name, code, quantity, price, …). `from_*`/`return_*` default to the shop profile.
- **2-level address**: `is_new_to_address: true` uses the post-07/2025 units (ward + province); `to_district_name` must then be empty. No `to_ward_code` / `to_district_id` on this page.
- **Idempotency**: re-sending an already-used `client_order_code` returns the previously created `order_code` instead of creating a duplicate.
- Success 200: `{ code: 200, message, data: { order_code, fee, total_fee, expected_delivery_time } }`.
- Errors 400 with `code_message`: `USER_ERR_COMMON`, `PHONE_INVALID`, `CLIENT_NOT_OWNER_OF_SHOP`, `ROUTE_NOT_FOUND_SERVICE`, `SERVICE_NOT_FOUND_CONFIG_FEE`; 500 `SERVER_ERROR_COMMON`.

## Cancel

`POST /shiip/public-api/v2/switch-status/cancel`, body `{ order_codes: string[], reason_code?, reason? }`. 200 `data: [{ order_code, result, message }]`. Cancellable: `ready_to_pick`, `picking`, `money_collect_picking`; already `cancel` → `result: true`; from `picked` on → `result: false`. Unknown code → 400 "Đơn hàng không tồn tại".

## Detail by client code

`GET /shiip/public-api/v2/shipping-order/detail-by-client-code?client_order_code=…` → same shape as order info (`order_code`, `status`, `cod_amount`, `updated_date`, …). Not found → 400 "Đơn hàng không tồn tại".

## Not confirmed

Exact required flags of `to_*` and dimension fields; GHN's matching of ward/province names (needs a sandbox run); Get Province/Ward (New) master-data shapes.

## From PR #359 (notes read 2026-12-24 on another machine)

- `to_ward_name`, `to_province_name` must match GHN's own catalogue word for word; `to_district_name` stays empty.
- `service_type_id` 5 (20 kg and up) needs the dimensions of each `items[]`.
- Fee: `POST …/v2/shipping-order/fee` takes `to_ward_id_v2`, GHN's own ward ID (Ticket 130, through Ticket 129).
- 2-level catalogue: `GET …/v3/master-data/province/all`, `GET …/v3/master-data/ward/all-by-province-id?province_id=` (at most 200 rows); the docs do not say the codes match the statistics office codes.
- The docs do not show the body GHN returns for a reused `client_order_code`.
