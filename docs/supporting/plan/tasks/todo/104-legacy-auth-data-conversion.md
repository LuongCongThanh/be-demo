---
status: in-progress
pr: #291
blocked-by: [96-shared-email-tokens-and-set-password, 103-signup-activation-and-consent]
---

# Convert legacy Auth data without guessing password provenance

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Ticket 96 cũ định nhận diện Google-only bằng `google_subject`, số điện thoại giả và `email_verified_at = created_at`, rồi xoá mật khẩu. Code tạo hai thời điểm riêng; khách Google có thể đã đặt mật khẩu thật qua quên mật khẩu. Không có trường phân biệt hash ngẫu nhiên với mật khẩu chủ Tài khoản đặt. [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md) chọn bảo toàn dữ liệu khi thiếu bằng chứng.

**Phạm vi.**

- [x] Kiểm kê và thử chuyển đổi trên fixture/snapshot kiểm soát được trước khi áp dụng thật; không xuất mật khẩu, token, hash mật khẩu hoặc email nguyên văn vào báo cáo. Báo số lượng từng nhóm và giới hạn phân loại.
- [x] Khách hàng Google đã xác thực email: giữ mật khẩu và số điện thoại nếu không có bằng chứng chắc chắn cho từng bản ghi rằng đó là dữ liệu giả do code cũ tạo. `google_subject`, `phone='0000000000'` và timestamp bằng/khác nhau không đủ chứng minh nguồn gốc mật khẩu. Không bắt buộc xoá được hash ngẫu nhiên để đóng ticket, không dựng cờ nhận diện giả. Quy tắc xoá dựa trên nguồn bổ sung phải được chủ dự án duyệt trước khi áp dụng.
- [x] Khách hàng `ACTIVE` nhưng `email_verified_at` null: chuyển `PENDING`, xoá mật khẩu chưa xác thực theo luồng chống chiếm email của ADR 0022; tăng `session_version`, thu hồi refresh token và token email còn dùng được trong cùng giao dịch. Chỉ áp dụng `CUSTOMER`; không đổi Admin, Staff hoặc Tài khoản `DISABLED`.
- [x] Không gửi thư hàng loạt, tạo Bằng chứng đồng ý suy đoán hoặc xoá Tài khoản `PENDING`. Chủ email tự lấy Link kích hoạt qua gửi lại/quên mật khẩu. Nhờ 103, phải thu đồng ý thiếu trước khi kích hoạt; Google đi qua cùng yêu cầu ở Ticket 98.
- [x] Chạy lại không thay đổi tiếp bản ghi đã chuyển. Trước triển khai có sao lưu và phương án khôi phục đã thử trên môi trường kiểm soát; không mô tả xoá mật khẩu là thao tác đảo ngược được bằng SQL.
- [x] `hasPassword` ở 100/101 phản ánh có hash lưu (`password_hash != null`), không chứng minh người dùng biết mật khẩu. Khách Google cũ không chắc nguồn gốc hash có thể vẫn nhận `true`; khắc phục bằng quên mật khẩu, không xoá đoán để làm cờ này đúng ý muốn. Google mới từ 98 luôn tạo `password_hash=null`.
- [x] Test: Google-only cũ, Google đã reset mật khẩu, Tài khoản mật khẩu rồi liên kết Google, timestamp bằng/khác nhau; mọi mật khẩu có thể là thật được giữ. Khách chưa xác thực chuyển `PENDING` và mất phiên cũ; Staff/Admin/`DISABLED` giữ nguyên; chạy lại không tăng version lần nữa; không tạo bằng chứng giả.
- [ ] Kiểm thử sau chuyển đổi: lấy link → thiếu đồng ý không kích hoạt → đồng ý (Backend ghi phiên bản đang hiệu lực) → kích hoạt/đăng nhập; Google `PENDING` tương tự khi 98 có mặt. Ghi số dòng thực tế và kết quả vào `## Kết quả` khi triển khai.

**Ngoài phạm vi.** Reset/xoá dữ liệu thật để đơn giản hoá migration; đổi mật khẩu Google đã xác thực; thu lại đồng ý hàng loạt từ `ACTIVE`; triển khai UI ở repo khác.

**Thứ tự merge và phát hành.** Sau 103, trước 98/100/101 theo [README](../../README.md#thứ-tự-thực-hiện). Merge migration không có nghĩa đã chạy trên database. Chỉ áp dụng ở đợt chuyển đổi khi Backend và giao diện sẵn sàng; không chạy riêng trên hệ thống còn phục vụ Auth cũ.

**Tiêu chí hoàn tất.**

- [x] Có test dữ liệu cũ/chạy lại; không dựa timestamp/số điện thoại để xoá mật khẩu.
- [ ] Khi triển khai: có số lượng trước/sau thực tế, phương án sao lưu/khôi phục, hạn chế `hasPassword`. Không yêu cầu thao tác database thật trong đợt chỉ sửa tài liệu này.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt khi triển khai; OpenAPI không đổi vì chuyển dữ liệu.

## Kết quả

Đã có migration, chưa chạy trên database thật nào. Merge vào `dev` không chạy migration; CI chỉ deploy staging/production khi `dev` được merge vào `main` ([08-operations.md](../../../../canonical/architecture/08-operations.md)), nên migration chạy ở đợt phát hành Auth phối hợp (ADR 0026). Không merge `dev` vào `main` trước khi Backend và hai giao diện sẵn sàng.

- Migration `prisma/migrations/20261210090000_legacy_auth_conversion/migration.sql`: một câu lệnh chuyển Khách hàng `ACTIVE` có `email_verified_at` null sang `PENDING`, xoá `password_hash`, `session_version += 1`, thu hồi refresh token và token email chưa dùng/chưa thu hồi. Không đổi Khách hàng đã xác thực (kể cả Google, phone `0000000000`, timestamp bằng hoặc khác), `STAFF`, `ADMIN`, `DISABLED`; không tạo Bằng chứng đồng ý, không gửi thư. Chạy lại không đổi gì vì bản ghi đã chuyển không còn `ACTIVE`.
- Không xoá hash Google nào: không có nguồn bổ sung được chủ dự án duyệt, nên `hasPassword` của Google cũ có thể vẫn `true` (khắc phục bằng quên mật khẩu).
- Kiểm kê: `scripts/legacy-auth-inventory.sql` chỉ trả số lượng theo nhóm (kèm `has_password`/`no_password`), không xuất email, hash, token, số điện thoại; giới hạn phân loại ghi trong file. Chạy trước và sau khi áp dụng để có số dòng thực tế.
- Test `test/system/auth/legacy-auth-conversion-migration.e2e-spec.ts`: dựng schema tạm, áp mọi migration trước đó rồi migration này trên fixture gồm Google-only cũ, Google đã reset, mật khẩu rồi liên kết Google, khách chưa xác thực (có và không Google), Staff/Admin chưa xác thực, khách `DISABLED`; kiểm trạng thái, phiên, token, không có consent, chạy lại không tăng version. Không chạy trên DB e2e chung vì `createTestUser` mặc định tạo khách `ACTIVE` chưa xác thực.
- Kiểm thử sau chuyển đổi (trên code): Tài khoản được chuyển có đúng trạng thái `PENDING`, không mật khẩu, không consent mà `auth-forgot-password.e2e-spec.ts` (gửi Link kích hoạt cho `PENDING`), `auth-set-password.e2e-spec.ts` (103) và `auth-google-activation.e2e-spec.ts` (98) đã phủ: thiếu đồng ý → `consent_required`, đồng ý (Backend ghi phiên bản đang hiệu lực) → kích hoạt và đăng nhập. Thêm case `PENDING` đã liên kết đúng `google_subject` (trạng thái migration tạo ra cho khách Google chưa xác thực) vào `auth-google-activation.e2e-spec.ts`. Kiểm thử lại trên môi trường thật vẫn làm khi triển khai.
- Sao lưu và khôi phục (PR #291): `scripts/legacy-auth-backup.sql` chép Tài khoản sẽ bị chuyển cùng refresh token và token email còn dùng được vào schema `legacy_auth_backup`. `scripts/legacy-auth-restore.sql` chỉ trả lại Tài khoản vẫn giữ id, email, `PENDING`, chưa có mật khẩu và `session_version` đúng bằng bản sao lưu cộng 1. Tài khoản đổi sau chuyển đổi được bỏ qua và đếm; chạy lại không đổi gì. Thứ tự chạy, quyền đọc bản sao lưu (giữ tối đa 7 ngày) và bảng số liệu cần điền nằm ở [runbook](../../../guides/legacy-auth-conversion-runbook.md). Xoá mật khẩu chỉ khôi phục được từ bản sao lưu, không đảo ngược được bằng SQL.
- Đã thử trên môi trường kiểm soát ngày 2026-12-16: test `test/system/auth/legacy-auth-backup-restore.e2e-spec.ts` (8 test, schema tạm) và một lần chạy đúng lệnh `psql` của runbook trên schema tạm trong `be_demo_test`.
- Còn lại khi triển khai: chạy runbook trên DB thật trong đợt phát hành Auth phối hợp, ghi số trước/sau và kết quả kiểm thử sau chuyển đổi vào đây.
- Kiểm tra ngày 2026-12-10 trên nhánh: `npm run lint`, `typecheck`, `test` (696 đạt), `test:e2e` (334 đạt, 6 skip) với `FRONTEND_URL` và `PRIVACY_POLICY_VERSION` đặt như CI.
- Chạy thử trên DB dev local ngày 2026-12-10 (không phải môi trường thật): trước 9 Tài khoản (7 Khách hàng `ACTIVE` đã xác thực, 1 Khách hàng `ACTIVE` chưa xác thực, 1 Admin); sau: `customer_active_verified_password:has_password` 7, `customer_pending:no_password` 1, `internal_admin_active:has_password` 1.
