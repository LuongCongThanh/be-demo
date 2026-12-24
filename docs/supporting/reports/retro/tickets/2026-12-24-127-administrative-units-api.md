# Ticket retro: 127-administrative-units-api

| Mode | Slices | Delivery target | Spec → publish          | Batch |
| ---- | ------ | --------------- | ----------------------- | ----- |
| full | 2      | pr              | 2026-12-24 → 2026-12-24 | none  |

## Went well

- Bốn câu hỏi mở của ticket được người dùng chốt một lần trước spec, nên code không phải làm lại.
- Dữ liệu đối chiếu với nguồn thứ hai; 22 khác biệt giải thích được bằng nghị quyết năm 2026.

## Rework

| #   | What went wrong                                    | Cost (retries, review rounds, hook blocks, repairs) | Cause                                              | Possible prevention                                              |
| --- | -------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Plan vượt giới hạn 8192 ký tự                      | 1 lần chạy lại gate cuối                            | Plan phải liệt kê từng file nên dài                | Chạy `check-ac-trace` ngay sau khi thêm file vào plan            |
| 2   | Đổi hàng loạt `26734` làm lệch fingerprint cố định | 1 test đỏ                                           | Thay bằng sed cả test có giá trị ghi sẵn           | Tìm giá trị hash ghi sẵn trước khi đổi fixture                   |
| 3   | E2E dừng khi khởi động                             | 1 lần chạy lại                                      | `.env.test` ở máy thiếu `PII_HMAC_SECRET`          | Global setup báo tên biến còn thiếu so với `.env.example`        |
| 4   | Thiếu ca "thiếu trường" của BR-ORD-04              | 1 lần chạy lại verify                               | Spec chỉ xét mã sai, chưa đọc đủ dòng traceability | Khi viết test design, chép nguyên kịch bản của dòng traceability |

## User corrections

- none

## Waits

- none
