---
status: done
pr: '#306'
blocked-by: []
---

# Bỏ index cũ "một ảnh chính cho mỗi Sản phẩm" để mỗi màu có ảnh chính riêng

## Yêu cầu

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [64](../done/64-product-image-presign-e2e.md). BR-CAT-05 (`docs/canonical/business/04-business-rules.md`): tối đa một ảnh chính cho mỗi (Sản phẩm, màu).

**Lỗi:** migration `20260911030156_init_ecommerce` tạo partial unique index `product_images_product_id_primary_unique` trên `("product_id") WHERE "is_primary"`. Migration `20261106120000_sizes_colors_variant_rules` thêm index đúng `product_images_one_primary_per_color` trên `("product_id", "color_id")` nhưng không xoá index cũ. Kết quả: Sản phẩm đã có ảnh chính cho màu A thì gắn ảnh `isPrimary: true` cho màu B trả 409 "Another primary image was set for this color at the same time" (`demotePrimary` chỉ hạ ảnh chính của màu B, rồi insert chạm index cũ). Ví dụ: `POST /admin/products/:id/images` lần lượt `{ colorId: A, isPrimary: true }` (201) rồi `{ colorId: B, isPrimary: true }` (409, kỳ vọng 201).

**Việc cần làm:** migration mới `DROP INDEX "product_images_product_id_primary_unique"`. Kiểm `schema.prisma` không khai index này. Bỏ `it.skip` của case "a new primary for color A demotes only A; color B keeps its primary" trong `test/admin/catalog/product-images.e2e-spec.ts`.

### Tiêu chí nghiệm thu

- [x] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
- [x] `prisma migrate diff` giữa schema và migrations rỗng.

## Kết quả

PR #306. Migration `20261217090000_drop_product_images_primary_per_product` xoá index `product_images_product_id_primary_unique`; index `product_images_one_primary_per_color` giữ BR-CAT-05. Ảnh chính cho màu B trả 201 thay vì 409. Case e2e "BR-CAT-05: a new primary for color A demotes only A; color B keeps its primary" đã bật lại.

- Kiểm tra ngày 2026-12-17 trên `be_demo_test`: test đỏ trước khi sửa (409), xanh sau khi sửa; `npm run lint`, `typecheck` đạt; `npm run test` 588/588; `npm run test:e2e` 420 đạt, 5 skip có từ trước; `prisma migrate diff --exit-code`: No difference detected.
- Verify gate của `delivery.config.json` thêm script `migrate-drift` (cùng lệnh drift của CI).
- Ghi chép giao Ticket: `.delivery/76-drop-one-primary-per-product-index/`, `.delivery/tickets/76-drop-one-primary-per-product-index/`.
