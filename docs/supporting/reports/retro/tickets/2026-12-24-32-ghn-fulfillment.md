# Ticket retro: 32-ghn-fulfillment

| Mode | Slices | Delivery target | Spec → publish          | Batch |
| ---- | ------ | --------------- | ----------------------- | ----- |
| full | 2      | pr              | 2026-12-24 → 2026-12-24 | none  |

## Went well

- Tách ticket ngay ở spec (32 / 128 / 129 / 130) giữ 32 trong hai lát; verify lần đầu xanh, review không cần vòng sửa.
- `FakeGhnClient` với các kiểu trả lời `created`, `lost`, `rejected`, `unavailable` cho phép kiểm cả luồng at-least-once của outbox trong e2e mà không cần GHN thật.
- Đưa ghi Cờ và `creation_failed` vào cùng một giao dịch ở consumer, nên chạy lại giữa chừng không mất Cờ và không ghi hai Cờ.

## Rework

| #   | What went wrong                                                                       | Cost (retries, review rounds, hook blocks, repairs) | Cause                                                                                                 | Possible prevention                                                                         |
| --- | ------------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | Worker không khởi động: thiếu `VariantDirectory`, `ConsentEvidence`, `RateLimitStore` | 3 lần chạy e2e                                      | `InventoryModule` kéo theo `AuthModule` và các port ghép ở `src/composition/`, chỉ `AppModule` import | Gotcha: module nghiệp vụ dùng trong worker cần các module ghép mà `AppModule` import        |
| 2   | conventions R7 đỏ cho `handover-requested.consumer.ts`, `ghn-client.ts`               | 1 lần đổi tên + sửa import                          | Hậu tố file trong `services/` và `services/contracts/` không được kiểm trước khi viết                 | Đọc `.claude/rules/coding-style.md` và R7 trước khi đặt tên file mới                        |
| 3   | Gate `scope` đỏ: plan thiếu file mới, file đổi tên                                    | 1 lần sửa plan                                      | Cột Files của plan ghi đường dẫn đầy đủ và tên cũ                                                     | Ghi tên file (basename) trong plan; cập nhật plan ngay khi đổi tên                          |
| 4   | Dòng traceability `T10–T14` và `Mục 4.5` không ghi PASS được                          | sửa script + 1 test mới                             | `check-traceability` chỉ đọc mã dạng `BR-…`/`T9`; khoảng và mã mục không khớp                         | Plan đọc mã dòng traceability của ticket và kiểm bằng `leadingCodes` trước khi đặt tên test |
| 5   | Verify `STALE` ba lần (đổi tên test, sửa tài liệu, file ticket)                       | 3 lần chạy lại verify                               | Sửa input sau gate verify                                                                             | Làm xong mọi sửa tài liệu và tên test trước khi chạy verify                                 |

## User corrections

- Chỉ ra PR #359 làm ở máy khác cho cùng ticket, với quyết định khác (giữ `ghn_ward_mappings`, 128 là phí ship). Flow không có bước kiểm PR đang mở của cùng ticket trước khi spec.
- Từ ghi chú của #359: API tính phí cần ID phường của GHN, nên 129 thành bắt buộc trước 130; tên phường/tỉnh phải đúng danh mục GHN và gói từ 20 kg cần kích thước được ghi thành rủi ro.

## Waits

- G1, G2 và hai lượt hỏi về PR #359: chờ người dùng trả lời, không tính vào thời gian làm.
