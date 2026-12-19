-- CreateEnum
CREATE TYPE "FabricPattern" AS ENUM ('SOLID', 'STRIPE', 'CHECK', 'HERRINGBONE', 'OTHER');

-- CreateEnum
CREATE TYPE "FabricSeason" AS ENUM ('SPRING_SUMMER', 'AUTUMN_WINTER', 'ALL_SEASON');

-- CreateEnum
CREATE TYPE "FabricSource" AS ENUM ('IN_STORE', 'SUPPLIER_ORDER');

-- CreateEnum
CREATE TYPE "StyleOptionKind" AS ENUM ('LAPEL', 'COLLAR');

-- CreateTable
-- Vải (BR-CAT-24): không có cột số mét hay định mức (BR-CAT-24.5).
CREATE TABLE "fabrics" (
    "id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "composition" VARCHAR(200) NOT NULL,
    "super_grade" INTEGER,
    "weight_grams_per_meter" INTEGER NOT NULL,
    "pattern" "FabricPattern" NOT NULL,
    "season" "FabricSeason" NOT NULL,
    "source" "FabricSource" NOT NULL,
    "color_id" UUID NOT NULL,
    "image_storage_key" TEXT,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "fabrics_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fabrics_code_check" CHECK ("code" ~ '^[A-Z0-9-]+$'),
    CONSTRAINT "fabrics_super_grade_check" CHECK ("super_grade" IS NULL OR "super_grade" BETWEEN 80 AND 250),
    CONSTRAINT "fabrics_weight_grams_per_meter_check" CHECK ("weight_grams_per_meter" > 0)
);

-- CreateTable
CREATE TABLE "product_fabrics" (
    "product_id" UUID NOT NULL,
    "fabric_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_fabrics_pkey" PRIMARY KEY ("product_id","fabric_id")
);

-- CreateTable
CREATE TABLE "style_options" (
    "id" UUID NOT NULL,
    "kind" "StyleOptionKind" NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "image_storage_key" TEXT,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "style_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fabrics_code_key" ON "fabrics"("code");

-- CreateIndex
CREATE INDEX "fabrics_color_id_idx" ON "fabrics"("color_id");

-- CreateIndex
CREATE INDEX "product_fabrics_fabric_id_idx" ON "product_fabrics"("fabric_id");

-- CreateIndex
CREATE INDEX "style_options_kind_is_hidden_idx" ON "style_options"("kind", "is_hidden");

-- AddForeignKey
ALTER TABLE "fabrics" ADD CONSTRAINT "fabrics_color_id_fkey" FOREIGN KEY ("color_id") REFERENCES "colors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_fabrics" ADD CONSTRAINT "product_fabrics_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_fabrics" ADD CONSTRAINT "product_fabrics_fabric_id_fkey" FOREIGN KEY ("fabric_id") REFERENCES "fabrics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
