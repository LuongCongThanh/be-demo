-- CreateEnum
CREATE TYPE "PaymentGateway" AS ENUM ('VNPAY', 'MOMO');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED');
CREATE TYPE "PaymentConfirmationSource" AS ENUM ('IPN', 'RECONCILIATION');

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "gateway" "PaymentGateway" NOT NULL,
    "gateway_txn_ref" VARCHAR(100) NOT NULL,
    "gateway_txn_id" VARCHAR(255),
    "amount_requested" BIGINT NOT NULL,
    "amount_captured" BIGINT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "payment_url" TEXT,
    "payment_url_expires_at" TIMESTAMPTZ(6) NOT NULL,
    "confirmed_via" "PaymentConfirmationSource",
    "succeeded_at" TIMESTAMPTZ(6),
    "last_reconciled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "payments"
ADD CONSTRAINT "payments_amount_requested_ck" CHECK ("amount_requested" > 0),
ADD CONSTRAINT "payments_amount_captured_ck" CHECK ("amount_captured" IS NULL OR "amount_captured" >= 0);

-- CreateTable
CREATE TABLE "payment_notifications" (
    "id" UUID NOT NULL,
    "payment_id" UUID,
    "gateway" "PaymentGateway" NOT NULL,
    "dedup_key" VARCHAR(255) NOT NULL,
    "raw_payload" JSONB NOT NULL,
    "processed_at" TIMESTAMPTZ(6),
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payments_gateway_txn_ref_key" ON "payments"("gateway_txn_ref");
CREATE INDEX "payments_order_id_created_at_idx" ON "payments"("order_id", "created_at" DESC);
CREATE INDEX "payments_status_last_reconciled_at_created_at_idx" ON "payments"("status", "last_reconciled_at", "created_at");
CREATE UNIQUE INDEX "payment_notifications_gateway_dedup_key_key" ON "payment_notifications"("gateway", "dedup_key");
CREATE INDEX "payment_notifications_processed_at_received_at_idx" ON "payment_notifications"("processed_at", "received_at");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_notifications" ADD CONSTRAINT "payment_notifications_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
