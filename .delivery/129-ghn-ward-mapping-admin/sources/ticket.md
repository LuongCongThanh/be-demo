---
status: todo
pr:
blocked-by:
  - 32-ghn-fulfillment
---

# Admin ánh xạ phường/xã sang GHN

## Yêu cầu

**What to build:** Theo US-1004, Admin xem phường/xã chưa ánh xạ sang GHN cùng số đơn bị ảnh hưởng, và cập nhật ánh xạ để các đơn đó bàn giao lại được.

**Blocked by:** 32-ghn-fulfillment

> Tách từ [Ticket 32](../done/32-ghn-fulfillment.md) ngày 2026-12-24 (người dùng chốt khi bắt đầu giao 32). Cờ `shipment_creation_failed` đã có từ 32. Ticket 32 gửi địa chỉ 2 cấp (`is_new_to_address`) bằng tên phường/tỉnh của danh mục 127, nên chưa có `ghn_ward_mappings`.

> Sửa 2026-12-24 (người dùng chốt khi xem lại PR #359): ticket này **bắt buộc trước 130**, vì API tính phí của GHN nhận `to_ward_id_v2` (ID riêng của GHN), không nhận tên. Bảng `ghn_ward_mappings` giữ ID và tên 2 cấp của GHN, không có quận; đồng bộ khớp theo tên từ `GET /shiip/public-api/v3/master-data/province/all` và `…/v3/master-data/ward/all-by-province-id?province_id=` (tối đa 200 dòng mỗi lần). API tạo đơn cần tên đúng nguyên văn danh mục GHN: nếu sandbox từ chối tên của 127, 32 lấy tên GHN từ bảng này. Số đơn có Cờ do thiếu ánh xạ lấy qua `checkout`, vì `fulfillment` không gọi `checkout`.

- [ ] Bảng `ghn_ward_mappings` (ID và tên phường, tỉnh của GHN) và lệnh đồng bộ theo tên từ danh mục GHN v3.
- [ ] Admin xem được phường/xã chưa ánh xạ sang GHN cùng số đơn có Cờ do thiếu ánh xạ, và cập nhật ánh xạ GHN cho một phường/xã.
- [ ] Ghi người xác nhận ánh xạ; đơn có Cờ do thiếu ánh xạ tiếp tục xử lý được sau khi ánh xạ hợp lệ.
- [ ] Kiểm thử quyền Admin-only, danh sách phường chưa ánh xạ, cập nhật ánh xạ và xử lý Cờ liên quan.
