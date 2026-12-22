-- Ticket 30: lịch sử trạng thái Đơn hàng (ordering.md §3) và trả lượt Voucher khi huỷ (BR-VCH-08).

-- CreateEnum
CREATE TYPE "OrderActorType" AS ENUM ('BUYER', 'STAFF', 'SYSTEM');

-- AlterTable
ALTER TABLE "voucher_usages" ADD COLUMN     "released_at" TIMESTAMPTZ(6);

-- CreateIndex: trả lượt tìm lượt dùng theo đơn (`releaseUsageOfOrder`); khoá ngoại `order_id` cũng cần index.
CREATE INDEX "voucher_usages_order_id_idx" ON "voucher_usages"("order_id");

-- CreateTable
CREATE TABLE "order_status_histories" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "from_status" "OrderStatus",
    "to_status" "OrderStatus" NOT NULL,
    "transition" VARCHAR(10) NOT NULL,
    "actor_type" "OrderActorType" NOT NULL,
    "actor_user_id" UUID,
    "reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_status_histories_order_id_created_at_idx" ON "order_status_histories"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "order_status_histories_actor_user_id_idx" ON "order_status_histories"("actor_user_id");

-- AddForeignKey
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
