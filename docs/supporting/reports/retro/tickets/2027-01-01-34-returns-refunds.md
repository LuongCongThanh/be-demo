# Ticket retro: 34-returns-refunds

| Mode | Slices | Delivery target | Spec → publish          | Batch |
| ---- | ------ | --------------- | ----------------------- | ----- |
| full | 3      | pr              | 2027-01-01 → 2027-01-01 | none  |

## Went well

- Đối chiếu thiết kế với SQL trước khi viết migration tìm ra UK `NULLS NOT DISTINCT` chặn nhầm hai đơn khác nhau.
- Gỡ từng guard và từng khoá cho thấy test đua nào thật sự bắt được lỗi.

## Rework

| #   | What went wrong                                                          | Cost (retries, review rounds, hook blocks, repairs) | Cause                                                                              | Possible prevention                                                                                                    |
| --- | ------------------------------------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1   | Hai đường tạo Hoàn tiền khoá nguồn tiền và đơn ngược chiều, gây deadlock | 1 vòng review                                       | Chỉ xét khoá `FOR UPDATE` tự viết, quên `INSERT` lấy khoá FK trên bảng cha         | Ghi thứ tự khoá của mọi đường vào plan, tính cả khoá FK                                                                |
| 2   | Job Hoàn tất có thể bị 500 đơn bị giữ chiếm hết lô                       | cùng vòng review                                    | Thêm guard vào job đọc theo lô mà không xét đơn bị bỏ qua                          | Thêm điều kiện bỏ qua vào job theo lô thì thêm test một lô đầy bị bỏ qua                                               |
| 3   | Test migration cũ `cod_collections` đỏ                                   | 1 lần chạy e2e đầy đủ                               | FK mới trỏ tới bảng mà test đó `DROP`                                              | `git grep "DROP TABLE <bảng>" test` khi thêm FK (`gotchas/test-fixtures.md`)                                           |
| 4   | Test deadlock đầu tiên vẫn xanh khi gỡ khoá                              | 1 lần viết lại                                      | Hai lệnh dùng hai Thanh toán khác nhau, không tranh nhau                           | Giữ khoá chung bằng giao dịch của test rồi chờ đúng số phiên đợi (`test/support/lock-wait.ts`)                         |
| 5   | `check-verification` báo STALE sau khi commit, hai lần                   | 2 sự cố, 1 lần chạy lại gate không cần thiết        | `state.commits` thiếu SHA của commit vừa tạo, nên file của nó rơi khỏi fingerprint | Sau mỗi commit của Ticket, kể cả commit đóng, ghi SHA vào `state.commits` rồi chạy `check-verification` trước khi push |

## User corrections

- none

## Waits

- Hai worker review dừng vì hết hạn mức, chạy lại từ đầu
