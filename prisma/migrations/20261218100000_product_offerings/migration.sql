-- AlterTable
ALTER TABLE "product_images" ALTER COLUMN "color_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "bespoke_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "bespoke_price_from" BIGINT,
ADD COLUMN     "ready_to_wear_enabled" BOOLEAN NOT NULL DEFAULT true,
ALTER COLUMN "weight_grams" DROP NOT NULL;

-- ADR 0019: Giá từ của May đo là VND số nguyên > 0 khi có. "products_weight_grams_check" (> 0) giữ nguyên,
-- NULL vượt CHECK nên Nháp được thiếu cân nặng.
ALTER TABLE "products"
  ADD CONSTRAINT "products_bespoke_price_from_check" CHECK ("bespoke_price_from" IS NULL OR "bespoke_price_from" > 0);

-- Ảnh chung (color_id NULL) có một ảnh chính riêng; "product_images_one_primary_per_color" giữ cho ảnh theo màu
-- (NULL không trùng nhau trong unique index nên nó không bao nhóm này).
CREATE UNIQUE INDEX "product_images_one_primary_shared" ON "product_images"("product_id") WHERE "is_primary" AND "color_id" IS NULL;

-- AC10: Sản phẩm hiện có bán Hàng có sẵn, chưa bán May đo; trạng thái và ảnh giữ nguyên. Trùng giá trị mặc định
-- của cột, ghi tường minh để ý định không phụ thuộc vào DEFAULT.
UPDATE "products" SET "ready_to_wear_enabled" = true, "bespoke_enabled" = false;
