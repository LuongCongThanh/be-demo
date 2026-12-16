-- Ticket 104: CHỈ dùng được khi đã có bản sao lưu do scripts/legacy-auth-backup.sql chụp trước migration
-- 20261210090000_legacy_auth_conversion. Script chép lại giá trị từ bản sao lưu đó; xoá mật khẩu không đảo ngược được
-- bằng SQL, nên không có bản sao lưu thì chỉ còn bản chụp toàn DB. Runbook: docs/supporting/guides/legacy-auth-conversion-runbook.md.
-- Chạy: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f scripts/legacy-auth-restore.sql
--
-- Chỉ trả lại Tài khoản chưa ai chạm sau chuyển đổi: vẫn PENDING, không mật khẩu, cùng email, session_version đúng bằng
-- bản sao lưu + 1 (mọi thao tác Auth đổi trạng thái hay mật khẩu đều tăng version). Tài khoản chủ email đã kích hoạt
-- hoặc đổi sau đó bị bỏ qua và đếm, để không xoá mật khẩu chủ email vừa đặt. Với Tài khoản được trả lại: token còn dùng
-- được lúc sao lưu mở lại, token email tạo sau sao lưu (ví dụ Link kích hoạt mới) bị thu hồi.
-- Chạy lại không đổi gì: dòng đã trả lại không còn PENDING.
WITH restored AS (
    UPDATE users AS u
    SET "status" = b."status",
        "password_hash" = b."password_hash",
        "session_version" = b."session_version",
        "updated_at" = b."updated_at"
    FROM legacy_auth_backup.users AS b
    WHERE u."id" = b."id"
      AND u."email" = b."email"
      AND u."status" = 'PENDING'
      AND u."password_hash" IS NULL
      AND u."session_version" = b."session_version" + 1
    RETURNING u."id"
),
reopened_refresh_tokens AS (
    UPDATE refresh_tokens AS t
    SET "revoked_at" = NULL
    FROM legacy_auth_backup.refresh_tokens AS b
    WHERE t."id" = b."id" AND t."user_id" IN (SELECT "id" FROM restored)
    RETURNING t."id"
),
reopened_email_tokens AS (
    UPDATE auth_email_tokens AS t
    SET "revoked_at" = NULL
    FROM legacy_auth_backup.auth_email_tokens AS b
    WHERE t."id" = b."id" AND t."used_at" IS NULL AND t."user_id" IN (SELECT "id" FROM restored)
    RETURNING t."id"
),
revoked_new_email_tokens AS (
    UPDATE auth_email_tokens AS t
    SET "revoked_at" = now()
    WHERE t."user_id" IN (SELECT "id" FROM restored)
      AND t."created_at" > (SELECT "taken_at" FROM legacy_auth_backup.meta)
      -- Không bao giờ trùng dòng với reopened_email_tokens: PostgreSQL chỉ áp một lần sửa nếu hai CTE chạm cùng dòng.
      AND t."id" NOT IN (SELECT "id" FROM legacy_auth_backup.auth_email_tokens)
      AND t."used_at" IS NULL
      AND t."revoked_at" IS NULL
    RETURNING t."id"
),
already_restored AS (
    SELECT b."id"
    FROM legacy_auth_backup.users AS b
    JOIN users AS u ON u."id" = b."id"
    WHERE u."status" = b."status"
      AND u."password_hash" IS NOT DISTINCT FROM b."password_hash"
      AND u."session_version" = b."session_version"
)
-- Chỉ số lượng: restored + already_restored + skipped_changed_since_conversion = số dòng trong bản sao lưu.
SELECT
    (SELECT count(*) FROM restored)::int AS restored,
    (SELECT count(*) FROM already_restored)::int AS already_restored,
    ((SELECT count(*) FROM legacy_auth_backup.users)
        - (SELECT count(*) FROM restored)
        - (SELECT count(*) FROM already_restored))::int AS skipped_changed_since_conversion,
    (SELECT count(*) FROM reopened_refresh_tokens)::int AS reopened_refresh_tokens,
    (SELECT count(*) FROM reopened_email_tokens)::int AS reopened_email_tokens,
    (SELECT count(*) FROM revoked_new_email_tokens)::int AS revoked_new_email_tokens;
