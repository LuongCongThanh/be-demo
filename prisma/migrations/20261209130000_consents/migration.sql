-- Ticket 103: Bằng chứng đồng ý (module compliance). Chỉ thêm bảng mới.
-- CreateEnum
CREATE TYPE "ConsentPurpose" AS ENUM ('DATA_PROCESSING', 'MARKETING_EMAIL');

-- CreateEnum
CREATE TYPE "ConsentChannel" AS ENUM ('SIGNUP', 'CHECKOUT', 'ACCOUNT');

-- CreateTable
CREATE TABLE "consents" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "order_id" UUID,
    "purpose" "ConsentPurpose" NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "policy_version" TEXT NOT NULL,
    "channel" "ConsentChannel" NOT NULL,
    "ip_hmac" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "consents_user_id_purpose_created_at_idx" ON "consents"("user_id", "purpose", "created_at" DESC);

-- CreateIndex
CREATE INDEX "consents_order_id_idx" ON "consents"("order_id");

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Bằng chứng phải gắn với Tài khoản hoặc Đơn hàng (đồng ý lúc checkout của Khách vãng lai).
ALTER TABLE "consents" ADD CONSTRAINT "consents_subject_check" CHECK ("user_id" IS NOT NULL OR "order_id" IS NOT NULL);
