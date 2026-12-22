-- Ticket 88: Giữ hàng là bản ghi inventory_reservations có hạn, không phải bộ đếm (ADR 0003, 11-database §4.5).
-- Bộ đếm reserved_quantity luôn 0 (chưa code nào tăng), nên bỏ cột không mất dữ liệu.

-- CreateEnum
CREATE TYPE "InventoryReservationStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'RELEASED', 'EXPIRED');

-- AlterTable
ALTER TABLE "inventories" DROP COLUMN "reserved_quantity";

-- AlterTable
ALTER TABLE "inventory_movements" DROP COLUMN "after_reserved",
DROP COLUMN "before_reserved";

-- CreateTable
CREATE TABLE "inventory_reservations" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" "InventoryReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "inventory_reservations_pkey" PRIMARY KEY ("id")
);

-- Viết tay (Prisma DSL không biểu diễn được): số lượng dương, và một Giữ hàng ACTIVE mỗi (đơn, Biến thể).
ALTER TABLE "inventory_reservations"
ADD CONSTRAINT "inventory_reservations_quantity_ck" CHECK ("quantity" > 0);

CREATE UNIQUE INDEX "inventory_reservations_one_active_per_order_variant" ON "inventory_reservations"("order_id", "variant_id") WHERE "status" = 'ACTIVE';

-- CreateIndex
CREATE INDEX "inventory_reservations_order_id_idx" ON "inventory_reservations"("order_id");

-- CreateIndex
CREATE INDEX "inventory_reservations_variant_id_idx" ON "inventory_reservations"("variant_id");

-- CreateIndex
CREATE INDEX "inventory_reservations_status_expires_at_idx" ON "inventory_reservations"("status", "expires_at");

-- AddForeignKey
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
