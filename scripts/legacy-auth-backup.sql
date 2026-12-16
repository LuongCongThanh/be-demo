-- Ticket 104: sao lưu đúng các dòng mà migration 20261210090000_legacy_auth_conversion sẽ đổi, chạy NGAY TRƯỚC
-- `prisma migrate deploy` của đợt phát hành Auth phối hợp. Runbook: docs/supporting/guides/legacy-auth-conversion-runbook.md.
-- Chạy: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f scripts/legacy-auth-backup.sql
--
-- Không thay bản chụp toàn DB (PITR hoặc pg_dump): đây là đường khôi phục nhanh cho riêng nhóm bị chuyển đổi.
-- Schema sao lưu chứa hash mật khẩu và hash token: chỉ chủ DB đọc được; xoá khi kiểm thử sau chuyển đổi đạt, chậm nhất
-- 7 ngày (DROP SCHEMA legacy_auth_backup CASCADE). Chạy lần hai báo lỗi "already exists" thay vì ghi đè bản trước.
-- Điều kiện chọn dòng phải giống hệt migration và nhóm `customer_active_unverified_to_convert` của
-- scripts/legacy-auth-inventory.sql; sửa một bên thì sửa cả ba.
CREATE SCHEMA legacy_auth_backup;

-- clock_timestamp(): thời điểm chụp thật, không phải lúc giao dịch bắt đầu như now().
CREATE TABLE legacy_auth_backup.meta AS SELECT clock_timestamp() AS taken_at;

CREATE TABLE legacy_auth_backup.users AS
SELECT * FROM users
WHERE "role" = 'CUSTOMER' AND "status" = 'ACTIVE' AND "email_verified_at" IS NULL;

CREATE TABLE legacy_auth_backup.refresh_tokens AS
SELECT * FROM refresh_tokens
WHERE "revoked_at" IS NULL AND "user_id" IN (SELECT "id" FROM legacy_auth_backup.users);

CREATE TABLE legacy_auth_backup.auth_email_tokens AS
SELECT * FROM auth_email_tokens
WHERE "used_at" IS NULL AND "revoked_at" IS NULL AND "user_id" IN (SELECT "id" FROM legacy_auth_backup.users);

-- Bảng không thừa quyền của schema, và DB managed có thể có ALTER DEFAULT PRIVILEGES cấp quyền đọc cho vai khác:
-- thu hồi tường minh trên từng bảng. Runbook bước 3 kiểm lại bằng \dp legacy_auth_backup.*
REVOKE ALL ON ALL TABLES IN SCHEMA legacy_auth_backup FROM PUBLIC;

-- Chỉ số lượng; so `users` với nhóm customer_active_unverified_to_convert của lần kiểm kê trước.
SELECT
    (SELECT count(*) FROM legacy_auth_backup.users)::int AS users,
    (SELECT count(*) FROM legacy_auth_backup.refresh_tokens)::int AS refresh_tokens,
    (SELECT count(*) FROM legacy_auth_backup.auth_email_tokens)::int AS auth_email_tokens;
