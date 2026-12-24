# GHN API, đọc 2026-12-24 (developer.ghn.vn/en/docs)

- Base: sandbox `https://dev-online-gateway.ghn.vn`, production `https://online-gateway.ghn.vn`; header `Token`, `ShopId`. Tài khoản sandbox tạo ở developer.ghn.dev.
- Tạo: `POST /shiip/public-api/v2/shipping-order/create` (order/create). `is_new_to_address: true` nhận 2 cấp bằng TÊN `to_ward_name`, `to_province_name` đúng nguyên văn danh mục GHN, `to_district_name` để trống. `client_order_code` tối đa 50 ký tự, gửi lại thì trả `order_code` đã có. `cod_amount` tối đa 50.000.000; `weight` gram tối đa 50.000; `required_note` ∈ KHONGCHOXEMHANG, CHOXEMHANGKHONGTHU, CHOTHUHANG; `payment_type_id` 1 = shop trả. `service_type_id` 2 = dưới 20 kg, 5 = từ 20 kg và cần kích thước từng `items[]`.
- Phí: `POST …/v2/shipping-order/fee` dùng `to_ward_id_v2` (ID riêng của GHN). Thuộc Ticket 128.
- Danh mục 2 cấp: `GET …/v3/master-data/province/all`, `GET …/v3/master-data/ward/all-by-province-id?province_id=` (limit tối đa 200). Tài liệu không nói mã khớp mã Cục Thống kê.
- Tra cứu: `GET …/v2/shipping-order/detail?order_code=`, `…/detail-by-client-code?client_order_code=`; không có đơn → 400 "Đơn hàng không tồn tại".
- Huỷ: `POST …/v2/switch-status/cancel` `{ order_codes, reason_code, reason }`; chỉ `ready_to_pick`, `picking`, `money_collect_picking`; từ `picked` trả `result: false`.
- Webhook: PascalCase `OrderCode`, `ClientOrderCode`, `Type`, `Status`, `Time`, `Reason`…; không có chữ ký hay danh sách IP trong tài liệu, chỉ header tuỳ chỉnh cấu hình ở portal. 4xx (trừ 408, 429) không gửi lại; dedup `OrderCode + Type + Time`.
- Trạng thái cuối: delivered, returned, cancel, exception, lost, damage, scrap.
- Không ghi trong tài liệu: cột bắt buộc của create, body trả về khi trùng `client_order_code`, hạn mức API.
