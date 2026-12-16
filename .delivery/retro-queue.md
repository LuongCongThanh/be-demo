# Retro queue

## 121-staff-race-tests-to-system (2026-12-15, lite, 1 slice)
- Khi tách phần đầu file test bằng script, doc-comment của `describe` bị thay mất; trục Spec của review mới bắt được.
- check-ac-trace đọc tên file trong backtick ở bảng plan như đường dẫn test: `Promise.all` và tên file thiếu thư mục đều gây RED; ghi đường dẫn đầy đủ từ gốc repo.
- Làm nhiều ticket liền nhau: file `.delivery/` chưa commit đi theo khi đổi nhánh, nên phải làm xong từng ticket trước khi tạo nhánh tiếp theo.

## 57-lint-module-boundary-rules (2026-12-16, full, 2 slices)
- Spec review bắt câu "chưa có lint" sót ở `architecture/modules/auth.md`: Q6 liệt kê chỗ sửa bằng trí nhớ thay vì grep "Ticket 57" trong docs.
- Luật regex (R17) ban đầu bắt cả comment và lọt `TRUNCATE`, `"public"."users"`, `.user?.`: thiếu bảng phân vùng ca sai cho tên bảng trích dẫn và comment ngay từ test design.
- AC dạng "lệnh đạt" (AC06, AC07) không có test, nên `check-ac-trace` báo thiếu PASS; phải ghi kết quả lệnh thật thành JSON cho `collect-evidence`.
- PR #289 (Ticket 121): CI `pr-title` chặn type `test` vì PR có file `.delivery/`; PR giao Ticket luôn chứa state nên type `test`/`docs` không dùng được.
