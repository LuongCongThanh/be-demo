-- Ticket 104 (ADR 0022, ADR 0026): chuyển dữ liệu Auth cũ sang mô hình Chờ kích hoạt.
--
-- Chỉ một nhóm bị đổi: Khách hàng ACTIVE chưa xác thực email. Mật khẩu của họ chưa được chủ email xác nhận, có thể do
-- người khác đăng ký trước, nên chuyển PENDING, xoá mật khẩu, tăng session_version và thu hồi refresh token cùng token
-- email còn dùng được. Chủ email tự lấy Link kích hoạt qua gửi lại/quên mật khẩu và phải đồng ý trước khi kích hoạt
-- (Ticket 103); migration không tạo Bằng chứng đồng ý và không gửi thư.
--
-- Không đổi: Khách hàng đã xác thực (kể cả Google): `google_subject`, phone '0000000000' và timestamp không chứng minh
-- được hash là ngẫu nhiên, nên giữ mật khẩu và số điện thoại; STAFF, ADMIN và Tài khoản DISABLED.
--
-- Chạy lại không đổi gì: bản ghi đã chuyển không còn ACTIVE. Xoá mật khẩu không đảo ngược được bằng SQL; khôi phục chỉ
-- từ bản sao lưu chụp trước khi áp dụng. Kiểm kê trước/sau: scripts/legacy-auth-inventory.sql.
WITH converted AS (
    UPDATE "users"
    SET "status" = 'PENDING',
        "password_hash" = NULL,
        "session_version" = "session_version" + 1,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "role" = 'CUSTOMER' AND "status" = 'ACTIVE' AND "email_verified_at" IS NULL
    RETURNING "id"
),
revoked_refresh_tokens AS (
    UPDATE "refresh_tokens"
    SET "revoked_at" = CURRENT_TIMESTAMP
    WHERE "revoked_at" IS NULL AND "user_id" IN (SELECT "id" FROM converted)
    RETURNING "id"
)
UPDATE "auth_email_tokens"
SET "revoked_at" = CURRENT_TIMESTAMP
WHERE "used_at" IS NULL AND "revoked_at" IS NULL AND "user_id" IN (SELECT "id" FROM converted);
