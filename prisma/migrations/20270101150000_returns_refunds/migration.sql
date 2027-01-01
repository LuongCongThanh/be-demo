-- Ticket 34: Đổi trả (`returns`, `return_items`), Hoàn tiền (`refunds`, 11-database §4.8), nhập lại hàng của đơn Hoàn hàng
-- và đơn T14 chưa rời Kho (`orders.restocked_at`), movement gắn Đổi trả (`inventory_movements.return_id`).

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('RECORDED', 'RECEIVED', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReturnChannel" AS ENUM ('HOTLINE', 'ZALO');

-- CreateEnum
CREATE TYPE "ReturnReason" AS ENUM ('DEFECTIVE', 'WRONG_ITEM', 'CHANGED_MIND');

-- CreateEnum
CREATE TYPE "RefundReason" AS ENUM ('ORDER_CANCELLED', 'RETURNED_TO_SENDER', 'RETURN_ACCEPTED', 'AMOUNT_MISMATCH', 'UNEXPECTED_PAYMENT');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'REFUNDED');

-- AlterTable
ALTER TABLE "inventory_movements" ADD COLUMN     "return_id" UUID;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "restocked_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "returns" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "status" "ReturnStatus" NOT NULL DEFAULT 'RECORDED',
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "channel" "ReturnChannel" NOT NULL,
    "reason" "ReturnReason" NOT NULL,
    "notes" TEXT,
    "created_by" UUID NOT NULL,
    "received_by" UUID,
    "received_at" TIMESTAMPTZ(6),
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_items" (
    "id" UUID NOT NULL,
    "return_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "quantity_returned" INTEGER NOT NULL,
    "quantity_accepted" INTEGER,
    "restock" BOOLEAN,
    "refund_amount" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "return_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "payment_id" UUID,
    "cod_collection_id" UUID,
    "return_id" UUID,
    "reason" "RefundReason" NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "gateway_refund_ref" TEXT,
    "bank_transfer_ref" TEXT,
    "receiving_account_last4" CHAR(4),
    "recorded_by" UUID,
    "refunded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "returns_order_id_idx" ON "returns"("order_id");

-- CreateIndex
CREATE INDEX "returns_created_by_idx" ON "returns"("created_by");

-- CreateIndex
CREATE INDEX "returns_received_by_idx" ON "returns"("received_by");

-- CreateIndex
CREATE INDEX "returns_decided_by_idx" ON "returns"("decided_by");

-- CreateIndex
CREATE INDEX "return_items_order_item_id_idx" ON "return_items"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "return_items_return_id_order_item_id_key" ON "return_items"("return_id", "order_item_id");

-- CreateIndex
CREATE INDEX "refunds_order_id_idx" ON "refunds"("order_id");

-- CreateIndex
CREATE INDEX "refunds_payment_id_idx" ON "refunds"("payment_id");

-- CreateIndex
CREATE INDEX "refunds_cod_collection_id_idx" ON "refunds"("cod_collection_id");

-- CreateIndex
CREATE INDEX "refunds_return_id_idx" ON "refunds"("return_id");

-- CreateIndex
CREATE INDEX "refunds_recorded_by_idx" ON "refunds"("recorded_by");

-- CreateIndex
CREATE INDEX "refunds_status_created_at_idx" ON "refunds"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "inventory_movements_return_id_idx" ON "inventory_movements"("return_id");

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_received_by_fkey" FOREIGN KEY ("received_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_cod_collection_id_fkey" FOREIGN KEY ("cod_collection_id") REFERENCES "cod_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Viết tay từ đây (Prisma DSL không biểu diễn được).
-- Chỉ đơn có hàng chờ nhập lại mới được đánh dấu đã nhập lại (US-607).
ALTER TABLE "orders" ADD CONSTRAINT "orders_restocked_at_ck" CHECK (
  "restocked_at" IS NULL OR "status" = 'RETURNED_TO_SENDER'
  OR ("status" = 'CANCELLED' AND "goods_at_cancel" IS NOT DISTINCT FROM 'NOT_LEFT_WAREHOUSE')
);

ALTER TABLE "return_items"
ADD CONSTRAINT "return_items_quantity_returned_ck" CHECK ("quantity_returned" > 0),
ADD CONSTRAINT "return_items_quantity_accepted_ck" CHECK ("quantity_accepted" IS NULL OR "quantity_accepted" BETWEEN 0 AND "quantity_returned"),
ADD CONSTRAINT "return_items_refund_amount_ck" CHECK ("refund_amount" IS NULL OR "refund_amount" >= 0);

-- BR-REF-01, 03, 04: một nguồn tiền; chỉ Đổi trả có return_id; đơn COD chỉ hoàn khi Đổi trả; đã hoàn thì đủ mã và người ghi nhận.
ALTER TABLE "refunds"
ADD CONSTRAINT "refunds_amount_ck" CHECK ("amount" > 0),
ADD CONSTRAINT "refunds_source_ck" CHECK (num_nonnulls("payment_id", "cod_collection_id") = 1),
ADD CONSTRAINT "refunds_return_reason_ck" CHECK (("reason" = 'RETURN_ACCEPTED') = ("return_id" IS NOT NULL)),
ADD CONSTRAINT "refunds_cod_reason_ck" CHECK ("cod_collection_id" IS NULL OR "reason" = 'RETURN_ACCEPTED'),
ADD CONSTRAINT "refunds_receiving_account_last4_ck" CHECK ("receiving_account_last4" ~ '^[0-9]{4}$'),
ADD CONSTRAINT "refunds_refunded_ck" CHECK (
  "status" <> 'REFUNDED' OR (
    "refunded_at" IS NOT NULL AND "recorded_by" IS NOT NULL
    AND ("payment_id" IS NULL OR "gateway_refund_ref" IS NOT NULL)
    AND ("cod_collection_id" IS NULL OR ("bank_transfer_ref" IS NOT NULL AND "receiving_account_last4" IS NOT NULL))
  )
);

-- BR-REF-06: một thao tác một yêu cầu cho mỗi nguồn tiền. Partial theo cột nguồn khác null: với NULLS NOT DISTINCT, một UK
-- không partial sẽ coi Hoàn tiền của hai đơn khác nhau (cùng null ở cột nguồn kia) là trùng.
CREATE UNIQUE INDEX "refunds_payment_operation_key" ON "refunds"("payment_id", "reason", "return_id") NULLS NOT DISTINCT WHERE "payment_id" IS NOT NULL;
CREATE UNIQUE INDEX "refunds_cod_collection_operation_key" ON "refunds"("cod_collection_id", "reason", "return_id") NULLS NOT DISTINCT WHERE "cod_collection_id" IS NOT NULL;
