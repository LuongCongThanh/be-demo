-- BR-CAT-05: một ảnh chính cho mỗi (Sản phẩm, màu), giữ bởi "product_images_one_primary_per_color".
-- Index cũ của init_ecommerce chỉ cho một ảnh chính mỗi Sản phẩm, chặn ảnh chính của màu thứ hai.
DROP INDEX IF EXISTS "product_images_product_id_primary_unique";
