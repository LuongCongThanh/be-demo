-- Ticket 97 (ADR 0022, US-1001, US-1201): mời Quản lý shop bằng Lời mời thay vì Admin đặt mật khẩu.
-- Chỉ mở rộng: thêm loại token INVITATION, cho phép họ tên trống (người được mời tự điền sau), thêm bảng Lần khoá.
-- Trạng thái Lời mời không có bảng riêng: suy ra từ token INVITATION mới nhất trong auth_email_tokens.

-- AlterEnum
ALTER TYPE "AuthEmailTokenType" ADD VALUE 'INVITATION';

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "full_name" DROP NOT NULL;

-- Lần khoá: mỗi lần vô hiệu hoá Tài khoản ghi một dòng, chỉ thêm, không sửa. `auth` sở hữu vì `auth` sở hữu Trạng thái
-- Tài khoản. Lý do bắt buộc với Khách hàng (Ticket 101), không bắt buộc với Quản lý shop.
-- CreateTable
CREATE TABLE "account_disablements" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "disabled_by" UUID NOT NULL,
    "disabled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,

    CONSTRAINT "account_disablements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_disablements_user_id_disabled_at_idx" ON "account_disablements"("user_id", "disabled_at" DESC);

-- CreateIndex
CREATE INDEX "account_disablements_disabled_by_idx" ON "account_disablements"("disabled_by");

-- AddForeignKey
ALTER TABLE "account_disablements" ADD CONSTRAINT "account_disablements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_disablements" ADD CONSTRAINT "account_disablements_disabled_by_fkey" FOREIGN KEY ("disabled_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
