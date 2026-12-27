# Research: GHN 2-level master data (read 2026-12-28)

Sources: https://developer.ghn.vn/en/docs/master-data/get-province-new, https://developer.ghn.vn/en/docs/master-data/get-ward-new, https://developer.ghn.vn/en/docs/order/create

- `GET /shiip/public-api/v3/master-data/province/all?offset=&limit=`; `GET /shiip/public-api/v3/master-data/ward/all-by-province-id?province_id=&offset=&limit=`. Headers `Token`, `ShopId`. `limit` at most 200. 34 provinces; the largest province has 168 wards.
- Row: `{ _id: int, name, extension_names: string[], type, parent_id: int, status }`; `status` 1 active, 2 disabled, 10 deleted.
- `name` is the canonical name, sent verbatim as `to_province_name` / `to_ward_name` with `is_new_to_address: true`. Example: province `Hồ Chí Minh` (extension `thành phố hồ chí minh`), ward `Phường Vũng Tàu`.
- Unknown `province_id`: HTTP 200 with `data: null`.
- 401 for a missing token or an IP outside the whitelist.
- Create order, HTTP 400 `code_message`: `USER_ERR_COMMON` (validation), `PHONE_INVALID`, `CLIENT_NOT_OWNER_OF_SHOP`, `ROUTE_NOT_FOUND_SERVICE`, `SERVICE_NOT_FOUND_CONFIG_FEE`. The "Route not found" example has no `code_message`. No code says "unknown ward name".
