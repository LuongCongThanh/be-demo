-- Ticket 126: Khoản thu COD của module payment (11-database §4.7, business/05 T2, T7, T9, T11).
-- Một dòng mỗi đơn COD, số tiền = Tổng tiền đơn (BR-SHP-07); backfill đơn COD đã có trong cùng migration.

-- CreateEnum
CREATE TYPE "CodCollectionStatus" AS ENUM ('PENDING', 'COLLECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "cod_collections" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "CodCollectionStatus" NOT NULL DEFAULT 'PENDING',
    "collected_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cod_collections_pkey" PRIMARY KEY ("id")
);

-- Viết tay (Prisma DSL không biểu diễn được): tiền không âm; `collected_at` có khi và chỉ khi đã thu.
ALTER TABLE "cod_collections"
ADD CONSTRAINT "cod_collections_amount_ck" CHECK ("amount" >= 0),
ADD CONSTRAINT "cod_collections_collected_at_ck" CHECK (("status" = 'COLLECTED') = ("collected_at" IS NOT NULL));

-- CreateIndex
CREATE UNIQUE INDEX "cod_collections_order_id_key" ON "cod_collections"("order_id");

-- AddForeignKey
ALTER TABLE "cod_collections" ADD CONSTRAINT "cod_collections_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: đơn COD chưa ở trạng thái cuối → PENDING, đơn CANCELLED → CANCELLED. COMPLETED và
-- RETURNED_TO_SENDER (trạng thái cuối khác, business/05 §1) không có dòng; đơn online không có khoản thu COD.
INSERT INTO "cod_collections" ("id", "order_id", "amount", "status", "created_at", "updated_at")
SELECT gen_random_uuid(),
       o."id",
       o."total",
       CASE WHEN o."status" = 'CANCELLED' THEN 'CANCELLED'::"CodCollectionStatus" ELSE 'PENDING'::"CodCollectionStatus" END,
       CURRENT_TIMESTAMP,
       CURRENT_TIMESTAMP
FROM "orders" o
WHERE o."payment_method" = 'COD'
  AND o."status" NOT IN ('COMPLETED', 'RETURNED_TO_SENDER');

-- Kiểm kê: số dòng mỗi trạng thái phải bằng số đơn COD đủ điều kiện; lệch thì huỷ cả migration.
DO $$
DECLARE
  expected_pending bigint;
  expected_cancelled bigint;
  actual_pending bigint;
  actual_cancelled bigint;
BEGIN
  SELECT count(*) FILTER (WHERE "status" NOT IN ('CANCELLED', 'COMPLETED', 'RETURNED_TO_SENDER')),
         count(*) FILTER (WHERE "status" = 'CANCELLED')
    INTO expected_pending, expected_cancelled
    FROM "orders" WHERE "payment_method" = 'COD';
  SELECT count(*) FILTER (WHERE "status" = 'PENDING'),
         count(*) FILTER (WHERE "status" = 'CANCELLED')
    INTO actual_pending, actual_cancelled
    FROM "cod_collections";
  IF actual_pending <> expected_pending OR actual_cancelled <> expected_cancelled THEN
    RAISE EXCEPTION 'cod_collections backfill mismatch: pending %/%, cancelled %/%',
      actual_pending, expected_pending, actual_cancelled, expected_cancelled;
  END IF;
  RAISE NOTICE 'cod_collections backfill: % PENDING, % CANCELLED', actual_pending, actual_cancelled;
END $$;
