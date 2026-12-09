-- Ticket 103: gỡ hai bảng token cũ. Không chuyển token cũ: mã xác thực 6 chữ số không còn route, link đặt lại cũ hết hỗ trợ
-- ở đợt chuyển đổi (checklist phát hành). Thay bằng `auth_email_tokens` (Ticket 96).
-- DropForeignKey
ALTER TABLE "password_reset_tokens" DROP CONSTRAINT "password_reset_tokens_user_id_fkey";

-- DropForeignKey
ALTER TABLE "email_verification_tokens" DROP CONSTRAINT "email_verification_tokens_user_id_fkey";

-- DropTable
DROP TABLE "password_reset_tokens";

-- DropTable
DROP TABLE "email_verification_tokens";

