-- Ticket 128: inbox sự kiện GHN (fulfillment), backoff Đối soát trên Vận đơn, thời điểm giao của đơn (11-database §4.6, §4.9).
-- Webhook và Đối soát cùng ghi shipment_events; UK (shipment_id, dedup_key) chặn lưu lặp (business/05 §4.2).
-- CreateEnum
CREATE TYPE "ShipmentEventSource" AS ENUM ('WEBHOOK', 'RECONCILIATION');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "delivered_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "next_poll_at" TIMESTAMPTZ(6),
ADD COLUMN     "poll_attempts" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "shipment_events" (
    "id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "source" "ShipmentEventSource" NOT NULL,
    "dedup_key" TEXT NOT NULL,
    "ghn_status" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "raw_payload" JSONB NOT NULL,
    "applied_at" TIMESTAMPTZ(6),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "shipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shipment_events_shipment_id_dedup_key_key" ON "shipment_events"("shipment_id", "dedup_key");

-- AddForeignKey
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Viết tay (Prisma DSL không biểu diễn được): job thử lại chỉ quét sự kiện còn chờ áp dụng.
CREATE INDEX "shipment_events_pending_next_attempt_at_idx" ON "shipment_events"("next_attempt_at") WHERE "applied_at" IS NULL;
-- Viết tay: số lần thử không âm.
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_attempts_ck" CHECK ("attempts" >= 0);
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_poll_attempts_ck" CHECK ("poll_attempts" >= 0);
