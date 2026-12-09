---
status: todo
pr:
blocked-by: [96-shared-email-tokens-and-set-password, 103-signup-activation-and-consent]
---

# Convert legacy Auth data without guessing password provenance

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Ticket 96 cũ định nhận diện Google-only bằng `google_subject`, số điện thoại giả và `email_verified_at = created_at`, rồi xoá mật khẩu. Code tạo hai thời điểm riêng; khách Google có thể đã đặt mật khẩu thật qua quên mật khẩu. Không có trường phân biệt hash ngẫu nhiên với mật khẩu chủ Tài khoản đặt. [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md) chọn bảo toàn dữ liệu khi thiếu bằng chứng.

**Phạm vi.**

- [ ] Kiểm kê và thử chuyển đổi trên fixture/snapshot kiểm soát được trước khi áp dụng thật; không xuất mật khẩu, token, hash mật khẩu hoặc email nguyên văn vào báo cáo. Báo số lượng từng nhóm và giới hạn phân loại.
- [ ] Khách hàng Google đã xác thực email: giữ mật khẩu và số điện thoại nếu không có bằng chứng chắc chắn cho từng bản ghi rằng đó là dữ liệu giả do code cũ tạo. `google_subject`, `phone='0000000000'` và timestamp bằng/khác nhau không đủ chứng minh nguồn gốc mật khẩu. Không bắt buộc xoá được hash ngẫu nhiên để đóng ticket, không dựng cờ nhận diện giả. Quy tắc xoá dựa trên nguồn bổ sung phải được chủ dự án duyệt trước khi áp dụng.
- [ ] Khách hàng `ACTIVE` nhưng `email_verified_at` null: chuyển `PENDING`, xoá mật khẩu chưa xác thực theo luồng chống chiếm email của ADR 0022; tăng `session_version`, thu hồi refresh token và token email còn dùng được trong cùng giao dịch. Chỉ áp dụng `CUSTOMER`; không đổi Admin, Staff hoặc Tài khoản `DISABLED`.
- [ ] Không gửi thư hàng loạt, tạo Bằng chứng đồng ý suy đoán hoặc xoá Tài khoản `PENDING`. Chủ email tự lấy Link kích hoạt qua gửi lại/quên mật khẩu. Nhờ 103, phải thu đồng ý thiếu trước khi kích hoạt; Google đi qua cùng yêu cầu ở Ticket 98.
- [ ] Chạy lại không thay đổi tiếp bản ghi đã chuyển. Trước triển khai có sao lưu và phương án khôi phục đã thử trên môi trường kiểm soát; không mô tả xoá mật khẩu là thao tác đảo ngược được bằng SQL.
- [ ] `hasPassword` ở 100/101 phản ánh có hash lưu (`password_hash != null`), không chứng minh người dùng biết mật khẩu. Khách Google cũ không chắc nguồn gốc hash có thể vẫn nhận `true`; khắc phục bằng quên mật khẩu, không xoá đoán để làm cờ này đúng ý muốn. Google mới từ 98 luôn tạo `password_hash=null`.
- [ ] Test: Google-only cũ, Google đã reset mật khẩu, Tài khoản mật khẩu rồi liên kết Google, timestamp bằng/khác nhau; mọi mật khẩu có thể là thật được giữ. Khách chưa xác thực chuyển `PENDING` và mất phiên cũ; Staff/Admin/`DISABLED` giữ nguyên; chạy lại không tăng version lần nữa; không tạo bằng chứng giả.
- [ ] Kiểm thử sau chuyển đổi: lấy link → thiếu đồng ý không kích hoạt → đồng ý đúng phiên bản → kích hoạt/đăng nhập; Google `PENDING` tương tự khi 98 có mặt. Ghi số dòng thực tế và kết quả vào `## Kết quả` khi triển khai.

**Ngoài phạm vi.** Reset/xoá dữ liệu thật để đơn giản hoá migration; đổi mật khẩu Google đã xác thực; thu lại đồng ý hàng loạt từ `ACTIVE`; triển khai UI ở repo khác.

**Thứ tự merge và phát hành.** Sau 103, trước 98/100/101 theo [README](../../README.md#thứ-tự-thực-hiện). Merge migration không có nghĩa đã chạy trên database. Chỉ áp dụng ở đợt chuyển đổi khi Backend và giao diện sẵn sàng; không chạy riêng trên hệ thống còn phục vụ Auth cũ.

**Tiêu chí hoàn tất.**

- [ ] Có test dữ liệu cũ/chạy lại; không dựa timestamp/số điện thoại để xoá mật khẩu.
- [ ] Khi triển khai: có số lượng trước/sau thực tế, phương án sao lưu/khôi phục, hạn chế `hasPassword`. Không yêu cầu thao tác database thật trong đợt chỉ sửa tài liệu này.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt khi triển khai; OpenAPI không đổi vì chuyển dữ liệu.

## Kết quả

Chưa triển khai. Tách từ Ticket 96 theo quyết định rà soát ngày 2026-12-09; chưa chạy migration hay thống kê dữ liệu thật.
