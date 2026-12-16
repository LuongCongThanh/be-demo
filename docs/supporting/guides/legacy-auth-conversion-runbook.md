# Runbook: chuyển đổi dữ liệu Auth cũ ở đợt phát hành Auth phối hợp

> **Tài liệu bổ trợ**: quy trình tay một lần cho [Ticket 104](../plan/tasks/todo/104-legacy-auth-data-conversion.md). Quyết định ở [ADR 0026](../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md). Xoá file này sau khi đợt phát hành xong và bản sao lưu đã xoá.

Migration `20261210090000_legacy_auth_conversion` chuyển Khách hàng `ACTIVE` chưa xác thực email sang `PENDING`: xoá `password_hash`, tăng `session_version`, thu hồi refresh token và token email còn dùng được. Không đổi Khách hàng đã xác thực (kể cả Google), `STAFF`, `ADMIN`, Tài khoản `DISABLED`.

**Xoá mật khẩu không đảo ngược được bằng SQL.** Muốn trả lại thì phải có bản sao lưu chụp trước migration (bước 3) hoặc bản chụp toàn DB (bước 1).

## Điều kiện bắt đầu

- Backend và hai giao diện đã sẵn sàng cho đợt phát hành (ADR 0026). Merge vào `dev` không chạy migration; không chạy runbook này trên hệ thống còn phục vụ Auth cũ.
- Người chạy có quyền chủ DB (tạo schema, đọc mọi bảng). `DATABASE_URL` trỏ đúng môi trường; xác nhận lại tên DB trước mỗi bước ghi.
- Mọi lệnh `psql` dùng `-v ON_ERROR_STOP=1 --single-transaction`: lỗi giữa chừng thì không đổi gì.
- Dừng traffic Auth (đăng ký, đăng nhập, kích hoạt) từ bước 2 tới hết bước 5. Tài khoản `ACTIVE` chưa xác thực tạo sau bước 3 vẫn bị migration chuyển nhưng không có trong bản sao lưu, nên khôi phục không trả lại được; bước 5 phát hiện khi số `customer_pending:no_password` tăng nhiều hơn số `users` ở bước 3.

## Các bước

| #   | Bước                                   | Lệnh                                                                                                                                                                                                                                                    | Kết quả cần thấy                                                                                                                                                                                                                                                                                                                                             |
| --- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Chụp toàn DB                           | PITR của PostgreSQL managed, ghi lại thời điểm khôi phục được; hoặc `pg_dump -Fc "$DATABASE_URL" -f before-104.dump`                                                                                                                                    | Thời điểm hoặc file dump                                                                                                                                                                                                                                                                                                                                     |
| 2   | Kiểm kê trước                          | `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/legacy-auth-inventory.sql`                                                                                                                                                                          | Bảng số lượng theo nhóm; ghi vào mục Kết quả                                                                                                                                                                                                                                                                                                                 |
| 3   | Sao lưu nhóm sẽ đổi                    | `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f scripts/legacy-auth-backup.sql`                                                                                                                                                        | `users` bằng nhóm `customer_active_unverified_to_convert:*` ở bước 2. Lỗi `already exists` nghĩa là đã có bản sao lưu cũ: dừng, kiểm tra, không xoá vội. Rồi `psql "$DATABASE_URL" -c '\dp legacy_auth_backup.*'`: chỉ chủ DB có quyền; thấy vai khác (quyền mặc định của DB managed) thì `REVOKE ALL ON ALL TABLES IN SCHEMA legacy_auth_backup FROM <vai>` |
| 4   | Chạy migration                         | `npx prisma migrate deploy --config prisma7.config.ts`                                                                                                                                                                                                  | Áp `20261210090000_legacy_auth_conversion`                                                                                                                                                                                                                                                                                                                   |
| 5   | Kiểm kê sau                            | Lệnh bước 2                                                                                                                                                                                                                                             | Không còn `customer_active_unverified_to_convert`; `customer_pending:no_password` tăng đúng số ở bước 3; nhóm khác giữ nguyên                                                                                                                                                                                                                                |
| 6   | Kiểm thử sau chuyển đổi                | Với một Tài khoản test đã chuyển: xin link qua quên mật khẩu → mở link khi thiếu đồng ý thì bị chặn (`consent_required`) → đồng ý (Backend ghi phiên bản chính sách đang hiệu lực) → kích hoạt và đăng nhập. Google `PENDING` đi cùng luồng ở Ticket 98 | Mọi bước như mô tả; ghi vào mục Kết quả                                                                                                                                                                                                                                                                                                                      |
| 7   | Khôi phục (chỉ khi bước 5 hoặc 6 hỏng) | `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f scripts/legacy-auth-restore.sql`                                                                                                                                                       | `restored` + `already_restored` + `skipped_changed_since_conversion` = số `users` ở bước 3                                                                                                                                                                                                                                                                   |
| 8   | Xoá bản sao lưu                        | Khi bước 6 đạt, chậm nhất 7 ngày sau bước 3: `psql "$DATABASE_URL" -c 'DROP SCHEMA legacy_auth_backup CASCADE'`                                                                                                                                         | Schema không còn                                                                                                                                                                                                                                                                                                                                             |

### Khôi phục làm gì

- Chỉ trả lại Tài khoản chưa ai chạm sau chuyển đổi: vẫn `PENDING`, không mật khẩu, cùng email, `session_version` bằng bản sao lưu + 1. Tài khoản chủ email đã kích hoạt hoặc đổi sau đó bị bỏ qua và đếm trong `skipped_changed_since_conversion`, để không xoá mật khẩu chủ email vừa đặt.
- Với Tài khoản được trả lại: refresh token và token email còn dùng được lúc sao lưu được mở lại; token email tạo sau sao lưu (ví dụ Link kích hoạt mới xin ở bước 6) bị thu hồi.
- Chạy lại không đổi gì. Muốn trả lại cả Tài khoản đã đổi sau chuyển đổi thì chỉ còn bản chụp toàn DB ở bước 1, và mọi dữ liệu sau thời điểm đó cũng mất.

### Bản sao lưu là dữ liệu nhạy cảm

Schema `legacy_auth_backup` chứa hash mật khẩu và hash token. Script thu hồi quyền `PUBLIC` trên schema; không cấp quyền đọc cho tài khoản ứng dụng hay người khác. Xoá ở bước 8.

## Hạn chế cần biết sau phát hành

- `hasPassword` (Ticket 100/101) nghĩa là có hash lưu, không nghĩa là chủ Tài khoản biết mật khẩu. Khách Google cũ không rõ nguồn gốc hash vẫn có thể nhận `true`; khắc phục bằng quên mật khẩu, không xoá hash theo phỏng đoán.
- Migration không gửi thư và không tạo Bằng chứng đồng ý: chủ email tự lấy Link kích hoạt qua gửi lại hoặc quên mật khẩu, và phải đồng ý trước khi kích hoạt (Ticket 103).

## Kết quả (điền khi chạy thật)

| Mục                                                                        | Giá trị |
| -------------------------------------------------------------------------- | ------- |
| Môi trường, ngày, người chạy                                               |         |
| Thời điểm PITR hoặc tên file dump (bước 1)                                 |         |
| Kiểm kê trước (bước 2)                                                     |         |
| Số dòng sao lưu: `users` / `refresh_tokens` / `auth_email_tokens` (bước 3) |         |
| Kiểm kê sau (bước 5)                                                       |         |
| Kiểm thử sau chuyển đổi (bước 6)                                           |         |
| Khôi phục (bước 7, nếu chạy)                                               |         |
| Ngày xoá bản sao lưu (bước 8)                                              |         |

Chép kết quả vào `## Kết quả` của Ticket 104 rồi đóng Ticket.

## Đã thử trên môi trường kiểm soát

- Diễn tập bằng đúng lệnh `psql` của bước 2, 3, 4, 5, 7, 8 trên schema tạm trong `be_demo_test` (2026-12-16): sao lưu 2 Tài khoản, sao lưu lần hai báo `already exists`, kiểm kê sau thấy cả 2 ở `customer_pending:no_password`, khôi phục `restored` 2, chạy lại `already_restored` 2, `\dp` chỉ có chủ DB, xoá xong không còn schema. Log: `.delivery/104-legacy-auth-data-conversion/logs/psql-rehearsal.log`.

`test/system/auth/legacy-auth-backup-restore.e2e-spec.ts` chạy bước 2, 3, 4, 7 trên một schema tạm trong DB e2e, với chín Tài khoản gồm bốn trường hợp sau chuyển đổi: chủ email đã kích hoạt, chỉ xin link mới, email bị đổi, phiên bị tăng thêm. Test kiểm tra:

- khôi phục trả mọi dòng chưa bị chạm về đúng giá trị trước migration;
- Tài khoản đã kích hoạt giữ mật khẩu mới; Tài khoản đổi email hoặc tăng phiên sau chuyển đổi bị bỏ qua;
- token email đã dùng giữa chừng không mở lại; kiểm kê trước/sau khớp số sao lưu;
- nhóm ngoài chuyển đổi không đổi;
- sao lưu lần hai báo lỗi, khôi phục lần hai không đổi gì.
