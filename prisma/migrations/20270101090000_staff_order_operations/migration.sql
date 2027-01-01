-- Ticket 33: thời điểm Hoàn tất (T13) và hàng ở đâu khi huỷ đơn đang giao (T14) trên orders (11-database §4.6).
-- CreateEnum
CREATE TYPE "GoodsAtCancel" AS ENUM ('NOT_LEFT_WAREHOUSE', 'LOST_OR_DAMAGED');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "completed_at" TIMESTAMPTZ(6),
ADD COLUMN     "goods_at_cancel" "GoodsAtCancel";

-- CreateIndex
CREATE INDEX "orders_status_delivered_at_idx" ON "orders"("status", "delivered_at");

-- Viết tay (Prisma DSL không biểu diễn được): đếm đơn Hoàn hàng trước đây của một SĐT (BR-ORD-11).
CREATE INDEX "orders_returned_to_sender_contact_phone_idx" ON "orders"("contact_phone") WHERE "status" = 'RETURNED_TO_SENDER';
-- Viết tay: chỉ đơn đã huỷ mới có lựa chọn của T14.
ALTER TABLE "orders" ADD CONSTRAINT "orders_goods_at_cancel_ck" CHECK ("goods_at_cancel" IS NULL OR "status" = 'CANCELLED');
