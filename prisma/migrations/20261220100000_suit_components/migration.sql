-- CreateTable
-- Món của Bộ vest (BR-CAT-26.2, ADR 0020): mỗi Bộ vest tối đa một món mỗi loại; Giỏ hàng, Đơn hàng không đọc bảng này.
CREATE TABLE "suit_components" (
    "suit_id" UUID NOT NULL,
    "garment_type" "GarmentType" NOT NULL,
    "component_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suit_components_pkey" PRIMARY KEY ("suit_id","garment_type"),
    CONSTRAINT "suit_components_garment_type_check" CHECK ("garment_type" IN ('JACKET', 'TROUSERS', 'WAISTCOAT')),
    CONSTRAINT "suit_components_not_self_check" CHECK ("suit_id" <> "component_id")
);

-- CreateIndex
CREATE INDEX "suit_components_component_id_idx" ON "suit_components"("component_id");

-- AddForeignKey
ALTER TABLE "suit_components" ADD CONSTRAINT "suit_components_suit_id_fkey" FOREIGN KEY ("suit_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suit_components" ADD CONSTRAINT "suit_components_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
