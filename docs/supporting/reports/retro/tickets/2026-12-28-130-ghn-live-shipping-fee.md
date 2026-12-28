# Ticket retro: 130-ghn-live-shipping-fee

| Mode | Slices | Delivery target | Spec → publish          | Batch |
| ---- | ------ | --------------- | ----------------------- | ----- |
| full | 2      | pr              | 2026-12-28 → 2026-12-28 | none  |

## Went well

- Đọc tài liệu tính phí của GHN trước khi viết spec cho thấy API nhận `to_ward_id_v2`, nên dùng thẳng ID của `ghn_ward_mappings`, không phải làm lại adapter.
- Tìm trước mọi spec e2e xoá đơn nên việc đơn nào cũng có Cờ phí dự phòng không làm đỏ spec nào.
- Chia bộ e2e thành 4 phần, mỗi phần một DB sao từ DB đã seed và một Redis DB riêng: 98 giây thay vì 312 giây, cùng số test.

## Rework

| #   | What went wrong                                                            | Cost (retries, review rounds, hook blocks, repairs) | Cause                                                                                                                | Possible prevention                                             |
| --- | -------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1   | Gate cuối đỏ ở `migrate-drift` dù ticket không đổi schema                  | 1 lần chạy lại gate                                 | `scripts/check-migrate-drift.sh` luôn nạp `.env.test`, đè `DATABASE_URL` đã đặt; DB test trên máy thiếu migration cũ | Cho script giữ biến đã đặt, như `vitest.config.e2e.ts`          |
| 2   | Review thấy thiếu khoá log và bước đồng bộ phường trong `08-operations.md` | 1 vòng review                                       | Plan liệt kê tài liệu theo module, không xét vận hành                                                                | Plan có log hoặc biến môi trường mới thì xét `08-operations.md` |
| 3   | Plan hứa test Tính thử hết hạn không hỏi GHN nhưng chưa viết               | cùng vòng review                                    | Viết bảng test sau khi đã đọc plan                                                                                   | Đối chiếu bảng test của plan trước khi chạy gate cuối           |

## User corrections

- none

## Waits

- none
