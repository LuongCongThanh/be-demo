# Ticket retro: 33-staff-order-operations

| Mode | Slices | Delivery target | Spec → publish          | Batch |
| ---- | ------ | --------------- | ----------------------- | ----- |
| full | 3      | pr              | 2027-01-01 → 2027-01-01 | none  |

## Went well

- Đọc Ticket 34, 106 và traceability trước khi viết spec cho thấy ai giữ guard Đổi trả của T13, nên không phải dựng bảng `returns` sớm.
- Hai lượt review độc lập tìm ra hai lỗi nghiệp vụ của T14 mà mọi test đang xanh không thấy.

## Rework

| #   | What went wrong                                                     | Cost (retries, review rounds, hook blocks, repairs) | Cause                                                                                       | Possible prevention                                                                          |
| --- | ------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | T14 huỷ được đơn GHN đã báo giao nhưng worker chưa áp dụng          | 1 vòng review                                       | Spec xét khoá đơn, không xét sự kiện đã lưu mà chưa áp dụng                                 | Chuyển trạng thái mới từ `SHIPPING` thì xét `shipments.status`, không chỉ `orders.status`    |
| 2   | GHN từ chối huỷ thì Staff không biết                                | cùng vòng review                                    | Coi log là đủ cho kết quả mà người phải xử lý                                               | Kết quả ngoài hệ thống cần người xử lý thì thành Cờ                                          |
| 3   | Partial index của `contact_phone` không được dùng                   | cùng vòng review                                    | Prisma gửi enum thành tham số ép kiểu, PostgreSQL không chứng minh được điều kiện của index | Thêm partial index theo enum thì chạy `EXPLAIN` với đúng câu SQL (`gotchas/prisma-index.md`) |
| 4   | Script sửa tài liệu chèn dòng cột vào bảng `users` thay vì `orders` | cùng vòng review                                    | Thay chuỗi ở chỗ khớp đầu tiên, mà cột `anonymized_at` có ở hai bảng                        | Xem lại diff tài liệu sau khi sửa bằng script                                                |

## User corrections

- none

## Waits

- none
