-- Ticket 104: kiểm kê dữ liệu Auth trước và sau migration 20261210090000_legacy_auth_conversion.
-- Chỉ đọc và chỉ trả số lượng: không xuất email, mật khẩu, hash, token hay số điện thoại.
-- Chạy: psql "$DATABASE_URL" -f scripts/legacy-auth-inventory.sql
--
-- Giới hạn phân loại: các nhóm Google chỉ mô tả dấu hiệu. Không dấu hiệu nào (google_subject, phone '0000000000',
-- timestamp) chứng minh hash là ngẫu nhiên, nên migration không xoá mật khẩu của các nhóm này.
-- Nhóm `customer_active_unverified_to_convert` dùng đúng điều kiện của migration và scripts/legacy-auth-backup.sql;
-- sửa một bên thì sửa cả ba. Thứ tự chạy: docs/supporting/guides/legacy-auth-conversion-runbook.md.
-- `has_password` nghĩa là có hash lưu, không nghĩa là chủ Tài khoản biết mật khẩu.
SELECT "group", count(*)::int AS accounts
FROM (
    SELECT CASE
        WHEN "role" <> 'CUSTOMER' THEN 'internal_' || lower("role"::text) || '_' || lower("status"::text)
        WHEN "status" = 'DISABLED' THEN 'customer_disabled'
        WHEN "status" = 'PENDING' THEN 'customer_pending'
        WHEN "email_verified_at" IS NULL THEN 'customer_active_unverified_to_convert'
        WHEN "google_subject" IS NOT NULL AND "phone" = '0000000000' THEN 'customer_google_placeholder_phone_kept'
        WHEN "google_subject" IS NOT NULL THEN 'customer_google_kept'
        ELSE 'customer_active_verified'
    END || CASE WHEN "password_hash" IS NULL THEN ':no_password' ELSE ':has_password' END AS "group"
    FROM "users"
) AS classified
GROUP BY "group"
ORDER BY "group";
