-- Ticket 32: Cờ cần xử lý của đơn (ordering) và Vận đơn GHN (fulfillment), 11-database §4.6, §4.9.
-- Bàn giao lại dùng lại dòng Vận đơn của đơn (UK order_id, BR-SHP-05); COD thu hộ = Tổng tiền với đơn COD (BR-SHP-07).
-- CreateEnum
CREATE TYPE "OrderFlagType" AS ENUM ('SHIPPING_FEE_FALLBACK', 'AMOUNT_MISMATCH', 'UNEXPECTED_PAYMENT', 'SHIPMENT_CREATION_FAILED', 'SHIPMENT_EXCEPTION');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('CREATING', 'CREATION_UNKNOWN', 'CREATED', 'CREATION_FAILED', 'PICKED', 'DELIVERING', 'DELIVERED', 'RETURNING', 'RETURNED', 'EXCEPTION', 'CANCELLED');

-- CreateTable
CREATE TABLE "order_flags" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "type" "OrderFlagType" NOT NULL,
    "details" JSONB,
    "resolved_at" TIMESTAMPTZ(6),
    "resolved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "order_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "ghn_order_code" VARCHAR(50),
    "status" "ShipmentStatus" NOT NULL,
    "cod_amount" BIGINT NOT NULL,
    "carrier_fee" BIGINT,
    "last_error" TEXT,
    "last_event_at" TIMESTAMPTZ(6),
    "handed_over_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_flags_order_id_idx" ON "order_flags"("order_id");

-- CreateIndex
CREATE INDEX "order_flags_resolved_by_idx" ON "order_flags"("resolved_by");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_order_id_key" ON "shipments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_ghn_order_code_key" ON "shipments"("ghn_order_code");

-- CreateIndex
CREATE INDEX "shipments_status_updated_at_idx" ON "shipments"("status", "updated_at");

-- CreateIndex
CREATE INDEX "shipments_handed_over_by_idx" ON "shipments"("handed_over_by");

-- AddForeignKey
ALTER TABLE "order_flags" ADD CONSTRAINT "order_flags_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_flags" ADD CONSTRAINT "order_flags_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_handed_over_by_fkey" FOREIGN KEY ("handed_over_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Viết tay (Prisma DSL không biểu diễn được): danh sách Cờ còn mở cho Staff.
CREATE INDEX "order_flags_open_created_at_idx" ON "order_flags"("created_at") WHERE "resolved_at" IS NULL;

-- Viết tay: tiền không âm; Vận đơn đã tạo ở GHN thì có mã GHN.
ALTER TABLE "shipments"
ADD CONSTRAINT "shipments_cod_amount_ck" CHECK ("cod_amount" >= 0),
ADD CONSTRAINT "shipments_carrier_fee_ck" CHECK ("carrier_fee" IS NULL OR "carrier_fee" >= 0),
ADD CONSTRAINT "shipments_ghn_order_code_ck" CHECK ("status" IN ('CREATING', 'CREATION_UNKNOWN', 'CREATION_FAILED') OR "ghn_order_code" IS NOT NULL);
