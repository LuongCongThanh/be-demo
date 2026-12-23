-- Ticket 125: transactional outbox dùng chung (ADR 0003, ADR 0007, 11-database §4.10).

-- CreateEnum
CREATE TYPE "OutboxEventStatus" AS ENUM ('PENDING', 'ENQUEUED', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6),
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outbox_events_status_processed_at_idx" ON "outbox_events"("status", "processed_at");

-- Viết tay (Prisma DSL không biểu diễn được): dispatcher và quét dòng kẹt chỉ đọc dòng chưa xong.
CREATE INDEX "outbox_events_due_idx" ON "outbox_events"("next_attempt_at") WHERE "status" IN ('PENDING', 'ENQUEUED');
