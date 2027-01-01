# Fixture và dọn dữ liệu test

- **E2E đỏ vì FK sau migration thêm FK `RESTRICT`** — cause: helper dọn dữ liệu trong `test/support/` xoá bảng cha trước bảng con mới.
  Fix: grep `deleteMany` của bảng cha trong `test/support/`, thêm lệnh xoá bảng con đứng trước. (116)
- **`check-staged` chặn commit vì fixture chứa `it.skip(` nguyên văn** — cause: nó tìm chuỗi đó trong file test, kể cả chuỗi dữ liệu.
  Fix: ghép chuỗi từ nhiều phần (`'it.' + 'skip('`) ngay khi viết; chạy `check-staged` trước G2. (124)
- **Test migration cũ đỏ "other objects depend on it"** — cause: migration mới thêm FK tới bảng mà test đó `DROP TABLE` để lùi về trước.
  Fix: `git grep "DROP TABLE <bảng>" test` khi thêm FK, rồi bỏ constraint đó trong test trước khi `DROP`. (34)
