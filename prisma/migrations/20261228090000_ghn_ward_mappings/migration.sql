-- Ticket 129: phường/xã của danh mục → ID và tên 2 cấp của GHN (fulfillment, 11-database §4.9, US-1004).
-- CreateTable
CREATE TABLE "ghn_ward_mappings" (
    "ward_code" TEXT NOT NULL,
    "ghn_province_id" INTEGER NOT NULL,
    "ghn_province_name" TEXT NOT NULL,
    "ghn_ward_id" INTEGER NOT NULL,
    "ghn_ward_name" TEXT NOT NULL,
    "verified_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ghn_ward_mappings_pkey" PRIMARY KEY ("ward_code")
);

-- CreateIndex
CREATE INDEX "ghn_ward_mappings_verified_by_idx" ON "ghn_ward_mappings"("verified_by");

-- AddForeignKey
ALTER TABLE "ghn_ward_mappings" ADD CONSTRAINT "ghn_ward_mappings_ward_code_fkey" FOREIGN KEY ("ward_code") REFERENCES "wards"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ghn_ward_mappings" ADD CONSTRAINT "ghn_ward_mappings_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Viết tay (Prisma DSL không biểu diễn được): ID của GHN là số dương.
ALTER TABLE "ghn_ward_mappings" ADD CONSTRAINT "ghn_ward_mappings_ghn_ids_ck" CHECK ("ghn_province_id" > 0 AND "ghn_ward_id" > 0);
