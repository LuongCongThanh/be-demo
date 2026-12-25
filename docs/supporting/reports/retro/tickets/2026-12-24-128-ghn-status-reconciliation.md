# Ticket retro: 128-ghn-status-reconciliation

| Mode | Slices | Delivery target | Spec → publish          | Batch |
| ---- | ------ | --------------- | ----------------------- | ----- |
| full | 3      | pr              | 2026-12-24 → 2026-12-24 | none  |

## Went well

- Hai câu hỏi spec (ánh xạ trạng thái GHN, ngưỡng 24 giờ của `creation_unknown`) chốt ngay ở spec, nên không slice nào phải làm lại phần nghiệp vụ.
- Ba slice qua slice gate từ lần đầu sau khi sửa định dạng; verify gate xanh ngay lần đầu.
- Review hai trục chạy song song bắt được hai lỗi thật mà test chưa phủ: lượt Đối soát giữ chân hàng đợi outbox, và 400 cho mã GHN đã biết bị tra lại mãi.

## Rework

| #   | What went wrong                                                                                                          | Cost (retries, review rounds, hook blocks, repairs) | Cause                                                                                                                    | Possible prevention                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Spec Q16 chốt "queue BullMQ mới", code phải chạy job trên hàng đợi outbox; spec không được sửa theo, review bắt lại (P1) | 1 vòng review                                       | BullMQ chỉ cho một `process` mỗi hàng đợi; ràng buộc phát hiện lúc code, quên cập nhật spec và quên hệ quả concurrency 1 | Khi đổi quyết định lúc code, sửa ngay dòng Q trong spec và ghi hệ quả vận hành; ghi gotcha "hàng đợi outbox concurrency 1" |
| 2   | `npm run test:e2e` đầy đủ đỏ TC-OBX-014 (so mọi lịch của hàng đợi)                                                       | 1 lần chạy lại                                      | Slice gate chỉ chạy spec của ticket; ticket đổi hàng đợi dùng chung mà plan không nêu test outbox                        | Plan nêu spec e2e của hạ tầng dùng chung mà ticket chạm (outbox, worker) vào cột E2E                                       |
| 3   | Report vượt giới hạn 10240 ký tự hai lần (sau mục 4, sau G2)                                                             | 3 lần sửa                                           | Bảng review viết dài, thêm dòng sau G2                                                                                   | Viết mục 4 gọn từ đầu: nhóm nit cùng loại vào một dòng                                                                     |
| 4   | Lệnh chuyển state sang verify chạy dù final gate đỏ                                                                      | 1 lần chạy lại gate                                 | Chuỗi `slice-gate … \| tail && transition-state`: `tail` trả 0                                                           | Không nối `transition-state` sau một pipe; kiểm `GATE GREEN` trước                                                         |
| 5   | Agent tài liệu để `TODO-SHA` trong ô PASS traceability, `conventions:check` đỏ                                           | 1 lần sửa                                           | Ô PASS cần SHA commit mà lúc đó chưa có; quy trình Ticket 32 ghi PASS ở commit đóng                                      | Dặn agent tài liệu: dòng traceability để `Not assessed`, ô PASS soạn sẵn cho bước đóng Ticket                              |

## User corrections

- G2: `delivered_at` lấy thời điểm GHN báo thay vì lúc worker áp dụng (gap R1) → thêm một vòng code, verify, review delta. Spec Q9 đáng ra phải hỏi mốc thời gian từ đầu vì T13 tính 7 ngày từ cột này.
- G2: chấp nhận rủi ro callback `cancel` chạy đua (R2) và lỗi không tạm thời dừng lượt Đối soát (R3).

## Waits

- Câu hỏi G2 chờ người dùng khoảng 39 phút.
