-- Ticket 51: sổ biến động có loại, đơn liên quan và lý do cố định (11-database §4.5, BR-INV-09).

-- CreateEnum
CREATE TYPE "InventoryMovementType" AS ENUM ('RECEIPT', 'ADJUSTMENT', 'STOCK_COUNT', 'SALE', 'CANCEL_RESTOCK', 'RETURN_RESTOCK', 'RETURN_TO_SENDER');

-- CreateEnum
CREATE TYPE "InventoryAdjustmentReason" AS ENUM ('RECEIPT', 'DAMAGED', 'SAMPLE', 'COUNT_CORRECTION', 'OTHER');

-- AlterTable: thêm cột mới, giữ lý do cũ để chuyển dữ liệu.
ALTER TABLE "inventory_movements" RENAME COLUMN "reason" TO "legacy_reason";
ALTER TABLE "inventory_movements" ADD COLUMN "note" VARCHAR(500),
ADD COLUMN "order_id" UUID,
ADD COLUMN "type" "InventoryMovementType",
ADD COLUMN "reason" "InventoryAdjustmentReason",
ALTER COLUMN "actor_user_id" DROP NOT NULL;

-- Backfill: xác nhận Kiểm kê ghi lý do "Stock count confirmation <id>"; mọi dòng khác là Điều chỉnh tồn kho
-- với lý do tự do, chuyển thành OTHER kèm ghi chú là lý do cũ.
UPDATE "inventory_movements"
SET "type" = 'STOCK_COUNT', "reason" = 'COUNT_CORRECTION', "note" = LEFT("legacy_reason", 500)
WHERE "legacy_reason" LIKE 'Stock count confirmation %';

UPDATE "inventory_movements"
SET "type" = 'ADJUSTMENT', "reason" = 'OTHER', "note" = LEFT("legacy_reason", 500)
WHERE "type" IS NULL;

ALTER TABLE "inventory_movements" ALTER COLUMN "type" SET NOT NULL;
ALTER TABLE "inventory_movements" DROP COLUMN "legacy_reason";

-- CreateIndex
CREATE INDEX "inventory_movements_created_at_idx" ON "inventory_movements"("created_at" DESC);

-- CreateIndex
CREATE INDEX "inventory_movements_order_id_idx" ON "inventory_movements"("order_id");

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
