-- Ticket 116: lịch sử truy cập dữ liệu cá nhân (CMP-07, 11-database §4.11). Chỉ thêm; query_hmac thay cho SĐT thô.
-- CreateEnum
CREATE TYPE "DataAccessAction" AS ENUM ('VIEW_CUSTOMER', 'VIEW_ORDER', 'SEARCH_BY_PHONE');

-- CreateTable
CREATE TABLE "data_access_logs" (
    "id" UUID NOT NULL,
    "staff_user_id" UUID NOT NULL,
    "action" "DataAccessAction" NOT NULL,
    "subject_user_id" UUID,
    "order_id" UUID,
    "query_hmac" TEXT,
    "ip_hmac" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_access_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_access_logs_staff_user_id_idx" ON "data_access_logs"("staff_user_id");

-- CreateIndex
CREATE INDEX "data_access_logs_subject_user_id_idx" ON "data_access_logs"("subject_user_id");

-- CreateIndex
CREATE INDEX "data_access_logs_order_id_idx" ON "data_access_logs"("order_id");

-- CreateIndex
CREATE INDEX "data_access_logs_created_at_idx" ON "data_access_logs"("created_at");

-- AddForeignKey
ALTER TABLE "data_access_logs" ADD CONSTRAINT "data_access_logs_staff_user_id_fkey" FOREIGN KEY ("staff_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_access_logs" ADD CONSTRAINT "data_access_logs_subject_user_id_fkey" FOREIGN KEY ("subject_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_access_logs" ADD CONSTRAINT "data_access_logs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

