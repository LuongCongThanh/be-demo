-- CreateEnum
CREATE TYPE "BodyMeasurement" AS ENUM ('CHEST', 'WAIST', 'HIP', 'SHOULDER_WIDTH', 'SLEEVE_LENGTH', 'INSEAM', 'NECK');

-- CreateTable
-- Bảng số đo (BR-CAT-23): giá trị theo mm, bội 5 (0,5 cm); không có bảng cho SUIT; chỉ MEN/WOMEN.
CREATE TABLE "size_chart_values" (
    "garment_type" "GarmentType" NOT NULL,
    "gender" "Gender" NOT NULL,
    "size_id" UUID NOT NULL,
    "measurement" "BodyMeasurement" NOT NULL,
    "value_mm" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "size_chart_values_pkey" PRIMARY KEY ("garment_type","gender","size_id","measurement"),
    CONSTRAINT "size_chart_values_value_mm_check" CHECK ("value_mm" > 0 AND "value_mm" % 5 = 0),
    CONSTRAINT "size_chart_values_garment_type_check" CHECK ("garment_type" <> 'SUIT'),
    CONSTRAINT "size_chart_values_gender_check" CHECK ("gender" IN ('MEN', 'WOMEN'))
);

-- CreateIndex
CREATE INDEX "size_chart_values_size_id_idx" ON "size_chart_values"("size_id");

-- AddForeignKey
ALTER TABLE "size_chart_values" ADD CONSTRAINT "size_chart_values_size_id_fkey" FOREIGN KEY ("size_id") REFERENCES "sizes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
