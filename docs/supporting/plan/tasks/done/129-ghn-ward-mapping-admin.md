---
status: done
pr: #363
blocked-by:
  - 32-ghn-fulfillment
---

# Admin ánh xạ phường/xã sang GHN

## Yêu cầu

**What to build:** Theo US-1004, Admin xem phường/xã chưa ánh xạ sang GHN cùng số đơn bị ảnh hưởng, và cập nhật ánh xạ để các đơn đó bàn giao lại được.

**Blocked by:** 32-ghn-fulfillment

> Tách từ [Ticket 32](32-ghn-fulfillment.md) ngày 2026-12-24 (người dùng chốt khi bắt đầu giao 32). Cờ `shipment_creation_failed` đã có từ 32. Ticket 32 gửi địa chỉ 2 cấp (`is_new_to_address`) bằng tên phường/tỉnh của danh mục 127, nên chưa có `ghn_ward_mappings`.

> Sửa 2026-12-24 (người dùng chốt khi xem lại PR #359): ticket này **bắt buộc trước 130**, vì API tính phí của GHN nhận `to_ward_id_v2` (ID riêng của GHN), không nhận tên. Bảng `ghn_ward_mappings` giữ ID và tên 2 cấp của GHN, không có quận; đồng bộ khớp theo tên từ `GET /shiip/public-api/v3/master-data/province/all` và `…/v3/master-data/ward/all-by-province-id?province_id=` (tối đa 200 dòng mỗi lần). API tạo đơn cần tên đúng nguyên văn danh mục GHN: nếu sandbox từ chối tên của 127, 32 lấy tên GHN từ bảng này. Số đơn có Cờ do thiếu ánh xạ lấy qua `checkout`, vì `fulfillment` không gọi `checkout`.

- [x] Bảng `ghn_ward_mappings` (ID và tên phường, tỉnh của GHN) và lệnh đồng bộ theo tên từ danh mục GHN v3.
- [x] Admin xem được phường/xã chưa ánh xạ sang GHN cùng số đơn có Cờ do thiếu ánh xạ, và cập nhật ánh xạ GHN cho một phường/xã.
- [x] Ghi người xác nhận ánh xạ; đơn có Cờ do thiếu ánh xạ tiếp tục xử lý được sau khi ánh xạ hợp lệ.
- [x] Kiểm thử quyền Admin-only, danh sách phường chưa ánh xạ, cập nhật ánh xạ và xử lý Cờ liên quan.

## Kết quả

- PR #363. Migration `20261228090000_ghn_ward_mappings`: ID và tên phường, tỉnh 2 cấp của GHN cho mỗi phường/xã, `verified_by` là Admin xác nhận (null khi lệnh đồng bộ khớp theo tên).
- `npm run ghn:sync-wards` khớp theo tên và `extension_names` của danh mục GHN v3; giữ dòng Admin đã xác nhận, in phường chưa khớp kèm ID các phường GHN chưa dùng. Chạy tay sau khi triển khai, cần `GHN_TOKEN`, `GHN_SHOP_ID`.
- `GET /admin/ghn-ward-mappings?unmapped=true` (số đơn có Cờ do thiếu ánh xạ, nhiều nhất trước) và `PUT /admin/ghn-ward-mappings/:wardCode` (`{ ghnProvinceId, ghnWardId }`, kiểm với GHN, ghi audit); hai Quyền `ADMINISTRATION_GHN_WARD_MAPPING_*` chỉ Admin có.
- Tạo Vận đơn gửi tên GHN khi phường đã ánh xạ; phường chưa ánh xạ mà GHN trả 400 có thể do địa chỉ thì Cờ `shipment_creation_failed` có `details.reason = ghn_ward_unmapped`. Ánh xạ xong, Quản lý shop bàn giao lại; gỡ Cờ thuộc Ticket 33.
- Chưa gọi GHN thật: danh mục v3 chờ nghiệm thu sandbox.
- Kiểm tra: unit 1393/1393; e2e 758/758 (TC-SHP-033..040 của Ticket).
