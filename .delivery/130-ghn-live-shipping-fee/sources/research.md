# Research: GHN fee API (read 2026-12-28)

Source: https://developer.ghn.vn/en/docs/order/calculate-fee

- `POST /shiip/public-api/v2/shipping-order/fee`, headers `Token`, `ShopId`.
- 2-level address: `is_new_to_address: true` needs `to_ward_id_v2` (int) and `to_address_v2` (string, full address).
- `weight` in grams, not zero. `service_type_id` 2 below 20 kg, 5 from 20 kg. `length`, `width`, `height` in whole cm. No default or limit is stated here; Create Order states at most 50,000 g and 200 cm.
- `items` is "used for heavy goods"; the page does not say it is required.
- `insurance_value`, `cod_value`, `coupon` are optional.
- 200: `{ code: 200, message, data: { total, service_fee, ... } }`; `data.total` is the whole fee in VND.
- 400: `USER_ERR_COMMON`, `WARD_IS_INVALID`, `CLIENT_NOT_OWNER_OF_SHOP`. 500: `SERVER_ERROR_COMMON`.
- No rate limit or response time is stated.
- Example: `{"is_new_to_address":true,"to_ward_id_v2":1003646,"to_address_v2":"15 Thùy Vân, Phường Vũng Tàu, TP. Hồ Chí Minh","service_type_id":2,"weight":600,"length":25,"width":20,"height":8}`.

Not tried against the sandbox: there is no token.
