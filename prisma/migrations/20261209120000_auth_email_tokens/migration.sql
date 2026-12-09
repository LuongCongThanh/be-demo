-- Ticket 96 (ADR 0022): mở rộng users cho Chờ kích hoạt và thêm token đặt mật khẩu dùng chung. Chỉ mở rộng, không đổi dữ liệu cũ.
-- CreateEnum
CREATE TYPE "AuthEmailTokenType" AS ENUM ('ACTIVATION', 'PASSWORD_RESET');

-- AlterEnum
ALTER TYPE "UserStatus" ADD VALUE 'PENDING';

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL,
ALTER COLUMN "phone" DROP NOT NULL;

-- CreateTable
CREATE TABLE "auth_email_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "AuthEmailTokenType" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_email_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auth_email_tokens_token_hash_key" ON "auth_email_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "auth_email_tokens_user_id_idx" ON "auth_email_tokens"("user_id");

-- AddForeignKey
ALTER TABLE "auth_email_tokens" ADD CONSTRAINT "auth_email_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Tối đa một token cùng loại còn dùng được mỗi Tài khoản, kể cả khi hai request phát hành đồng thời.
CREATE UNIQUE INDEX "auth_email_tokens_one_usable_per_type" ON "auth_email_tokens"("user_id", "type") WHERE "used_at" IS NULL AND "revoked_at" IS NULL;
