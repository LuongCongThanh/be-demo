# Retro queue

## 121-staff-race-tests-to-system (2026-12-15, lite, 1 slice)
- Khi tách phần đầu file test bằng script, doc-comment của `describe` bị thay mất; trục Spec của review mới bắt được.
- check-ac-trace đọc tên file trong backtick ở bảng plan như đường dẫn test: `Promise.all` và tên file thiếu thư mục đều gây RED; ghi đường dẫn đầy đủ từ gốc repo.
- Làm nhiều ticket liền nhau: file `.delivery/` chưa commit đi theo khi đổi nhánh, nên phải làm xong từng ticket trước khi tạo nhánh tiếp theo.
