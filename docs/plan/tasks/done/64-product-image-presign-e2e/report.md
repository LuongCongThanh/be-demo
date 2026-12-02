# Report: 64 e2e cho luồng ảnh Sản phẩm

Theo quy ước của ticket 58. Kho ảnh thay bằng `test/support/fake-image-storage.ts` (`FakeImageStorage` kế thừa Port `ImageStorage`). `createTestApp` dùng một instance mới cho mọi spec (mặc định như `FAKE_STORAGE` cũ: mọi key là JPEG 1 KB, xoá luôn thành công) và nhận option `imageStorage` để spec truyền instance của mình. Không đổi file nào trong `src/`.

## Case (`test/admin/catalog/product-images.e2e-spec.ts`)

| Case                                                                                                                   | Kết quả                   |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Presign 201: `uploadUrl`, `fields`, `expiresAt`, `storageKey` tiền tố `products/<productId>/`; stub ghi nhận key       | đạt                       |
| Presign: GIF, `size` 0, `size` > 5 MB → 400; Sản phẩm lạ 404; không token 401; Staff 403                               | đạt                       |
| Gắn ảnh bằng key vừa presign → 201; ảnh có trong `GET /admin/products/:id`                                             | đạt                       |
| Key presign cho Sản phẩm khác → 400, không tạo dòng                                                                    | đạt                       |
| 422: chưa upload, > 5 MB, định dạng GIF; hai case sau xoá file trong kho; không tạo dòng                               | đạt                       |
| BR-CAT-05: ảnh chính mới cho màu A chỉ hạ ảnh chính cũ của A; màu B giữ ảnh chính                                      | skip: màu B 409 (task 76) |
| Hai request gắn ảnh `isPrimary` cùng màu song song → mỗi request 201 hoặc 409, cuối cùng đúng một ảnh chính, không 500 | đạt                       |
| `PATCH` ảnh của Sản phẩm khác → 404, không đổi gì                                                                      | đạt                       |
| Xoá → 204, dòng mất, stub ghi nhận xoá key; xoá lần hai 404; Staff 403                                                 | đạt                       |
| Stub `destroy` ném lỗi → vẫn 204, dòng mất (best effort)                                                               | đạt                       |

Ổn định: spec chạy 10 lần liên tiếp, cả 10 lần `9 passed | 1 skipped`.

## Lỗi tìm thấy

| Task                                                           | Tình huống                                                           | Thực tế                                                             | Đúng            |
| -------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------- |
| [76](../../todo/76-drop-one-primary-per-product-index/spec.md) | Sản phẩm có ảnh chính cho màu A; gắn ảnh `isPrimary: true` cho màu B | 409 "Another primary image was set for this color at the same time" | 201 (BR-CAT-05) |

Nguyên nhân: index `product_images_product_id_primary_unique` (một ảnh chính cho mỗi Sản phẩm) của migration init vẫn còn bên cạnh index đúng `product_images_one_primary_per_color`. `products.e2e-spec.ts` không bắt được vì chỉ dùng một màu. CMS và Storefront hiện chỉ có được một ảnh chính cho cả Sản phẩm.

## Kiểm tra

- `npm run test:e2e`: 40 file đạt, 1 file skip; 301 test đạt, 9 skip (các case có task follow-up 69–76).
- `npm run e2e:contract-report`: 98/102 operation có happy path. Bốn operation ảnh đã ra khỏi cả hai bảng. Còn lại, ngoài phạm vi ticket này: `AdminProductOptionController_updateColor_v1`, `AdminStaffController_findOne_v1`, `ProductController_findOneBySlug_v1` (chưa gọi) và `ProductController_findOneVariant_v1` (chỉ có status ≥ 400).
- `npm run lint`, `npm run typecheck`: đạt.
