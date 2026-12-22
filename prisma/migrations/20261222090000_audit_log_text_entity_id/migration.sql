-- Ticket 89 (phương án A, người dùng chốt 2026-12-07): `entity_id` nhận cả khoá không phải uuid
-- (`category_languages.locale`, `settings.key`). Uuid cũ giữ nguyên dạng chuỗi; index dựng lại theo kiểu mới.

-- DropIndex
DROP INDEX "audit_logs_entity_type_entity_id_idx";

-- AlterTable
ALTER TABLE "audit_logs" ALTER COLUMN "entity_id" SET DATA TYPE TEXT;

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
