---
status: done
pr: #201
blocked-by:
  - 58-e2e-ci-gate
---

# E2e cho luồng ảnh Sản phẩm: presign, gắn, ảnh chính theo màu, xoá

## Yêu cầu

**Blocked by:** 58-e2e-ci-gate

**What to build:** E2e cho luồng ảnh Sản phẩm đầy đủ: ký upload, gắn ảnh đã upload, đặt ảnh chính theo từng màu, xoá ảnh. Kho ảnh thay bằng stub cấu hình được. Không đổi code trong `src/`.

**Nguồn:** BR-CAT-05 (`docs/canonical/business/04-business-rules.md`); task 20 (tải ảnh lên Cloudinary); Feature F02 trong workspace `docs/business-implementation/features.md` ("no e2e for image presign").

Work Item: `P0-TST-BE-IMG` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

### Hiện trạng

- Route: `POST /admin/products/:id/images/presign`, `POST /admin/products/:id/images`, `PATCH` và `DELETE /admin/products/:id/images/:imageId` trong `src/modules/catalog/product/admin/controllers/`. Logic: `src/modules/catalog/product/application/admin-product-image.service.ts`. Port kho ảnh: `ImageStorage` (`src/infrastructure/storage/storage.port.ts`), bind `useExisting: CloudinaryClient`.
- `createTestApp` thay `CloudinaryClient` bằng hằng `FAKE_STORAGE` cố định: mọi key coi như đã upload JPEG 1 KB, không ghi lại gì. Không test được 422 hay việc xoá file.
- `test/admin/catalog/products.e2e-spec.ts` mục "images per color" đã test: gắn ảnh với key tự tạo, một ảnh chính mỗi màu, `PATCH isPrimary` hạ ảnh chính cũ, màu lạ 400, Staff 403. **Không viết lại** các case này. Chưa có test cho presign, xoá ảnh, 422, key của Sản phẩm khác.
- Ảnh chính chặn đồng thời bằng partial unique index; adapter trả 409.

### Phạm vi

Theo mục "Quy ước cho 59–64" của [ticket 58](58-e2e-ci-gate.md). File: `test/admin/catalog/product-images.e2e-spec.ts`.

#### Stub kho ảnh (ticket này sở hữu)

- `test/support/fake-image-storage.ts`: class `FakeImageStorage` kế thừa `ImageStorage`. Mặc định giống hệt `FAKE_STORAGE` hiện tại (`publicUrl` trả `null`, `signUpload` trả URL và `fields` cố định, `findImage` trả `{ bytes: 1024, format: 'jpg' }`, `destroy` thành công), để các spec khác không đổi kết quả. Cho đặt kết quả `findImage` theo từng key (kể cả `null`), cho `destroy` ném lỗi, và ghi lại các key đã ký và đã xoá.
- `createTestApp` dùng `new FakeImageStorage()` thay hằng `FAKE_STORAGE` và thêm option `imageStorage` để spec truyền instance của mình.

#### Case

- [x] Presign: 201 trả `uploadUrl`, `fields`, `expiresAt`, `storageKey` có tiền tố `products/<productId>/`; stub ghi nhận key đó.
- [x] Presign 400: `contentType` `image/gif`, `size` 0, `size` vượt 5 MB. Sản phẩm không tồn tại 404. Không token 401. Staff 403.
- [x] Gắn ảnh bằng key vừa presign: 201, ảnh có trong `GET /admin/products/:id`.
- [x] Key presign cho Sản phẩm khác: 400.
- [x] 422: stub báo key chưa upload; file quá 5 MB; định dạng không cho phép. Hai trường hợp sau stub ghi nhận đã xoá key; không có dòng ảnh nào được tạo.
- [x] BR-CAT-05 ảnh chính theo màu: Sản phẩm có hai màu, mỗi màu một ảnh chính; đặt ảnh chính mới cho màu A không đổi ảnh chính của màu B.
- [x] Ảnh chính đồng thời: hai request gắn ảnh `isPrimary: true` cùng màu chạy song song: cuối cùng đúng một ảnh chính cho (Sản phẩm, màu), không có 500.
- [x] `PATCH` ảnh của Sản phẩm khác 404.
- [x] Xoá: 204, dòng ảnh mất, stub ghi nhận đã xoá key. Stub `destroy` ném lỗi: vẫn 204 (best effort). Xoá lần hai 404. Staff 403.

### Tiêu chí nghiệm thu

- [x] Mọi case ở mục Phạm vi có test đạt, hoặc `it.skip` kèm ticket follow-up.
- [x] `npm run e2e:contract-report` không còn ở bảng (a) hay (b): `AdminProductController_presignImage_v1`, `_createImage_v1`, `_updateImage_v1`, `_removeImage_v1`.
- [x] Mọi spec e2e khác vẫn đạt với `FakeImageStorage` mặc định.
- [x] Không đổi file trong `src/`; Swagger diff rỗng.
- [x] `npm run lint`, `typecheck`, `test:e2e` đạt; CI xanh.
- [x] `report.md` ghi kết quả và lỗi tìm thấy.

## Kết quả

### Report: 64 e2e cho luồng ảnh Sản phẩm (`report.md`)

Theo quy ước của ticket 58. Kho ảnh thay bằng `test/support/fake-image-storage.ts` (`FakeImageStorage` kế thừa Port `ImageStorage`). `createTestApp` dùng một instance mới cho mọi spec (mặc định như `FAKE_STORAGE` cũ: mọi key là JPEG 1 KB, xoá luôn thành công) và nhận option `imageStorage` để spec truyền instance của mình. Không đổi file nào trong `src/`.

#### Case (`test/admin/catalog/product-images.e2e-spec.ts`)

| Case                                                                                                                   | Kết quả                                  |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Presign 201: `uploadUrl`, `fields`, `expiresAt`, `storageKey` tiền tố `products/<productId>/`; stub ghi nhận key       | đạt                                      |
| Presign: GIF, `size` 0, `size` > 5 MB → 400; Sản phẩm lạ 404; không token 401; Staff 403                               | đạt                                      |
| Gắn ảnh bằng key vừa presign → 201; ảnh có trong `GET /admin/products/:id`                                             | đạt                                      |
| Key presign cho Sản phẩm khác → 400, không tạo dòng                                                                    | đạt                                      |
| 422: chưa upload, > 5 MB, định dạng GIF; hai case sau xoá file trong kho; không tạo dòng                               | đạt                                      |
| BR-CAT-05: ảnh chính mới cho màu A chỉ hạ ảnh chính cũ của A; màu B giữ ảnh chính                                      | skip: màu B 409 (task 76; sửa ở PR #306) |
| Hai request gắn ảnh `isPrimary` cùng màu song song → mỗi request 201 hoặc 409, cuối cùng đúng một ảnh chính, không 500 | đạt                                      |
| `PATCH` ảnh của Sản phẩm khác → 404, không đổi gì                                                                      | đạt                                      |
| Xoá → 204, dòng mất, stub ghi nhận xoá key; xoá lần hai 404; Staff 403                                                 | đạt                                      |
| Stub `destroy` ném lỗi → vẫn 204, dòng mất (best effort)                                                               | đạt                                      |

Ổn định: spec chạy 10 lần liên tiếp, cả 10 lần `9 passed | 1 skipped`.

#### Lỗi tìm thấy

| Task                                             | Tình huống                                                           | Thực tế                                                             | Đúng            |
| ------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------- |
| [76](./76-drop-one-primary-per-product-index.md) | Sản phẩm có ảnh chính cho màu A; gắn ảnh `isPrimary: true` cho màu B | 409 "Another primary image was set for this color at the same time" | 201 (BR-CAT-05) |

Nguyên nhân: index `product_images_product_id_primary_unique` (một ảnh chính cho mỗi Sản phẩm) của migration init vẫn còn bên cạnh index đúng `product_images_one_primary_per_color`. `products.e2e-spec.ts` không bắt được vì chỉ dùng một màu. CMS và Storefront hiện chỉ có được một ảnh chính cho cả Sản phẩm.

#### Kiểm tra

- `npm run test:e2e`: 40 file đạt, 1 file skip; 301 test đạt, 9 skip (các case có task follow-up 69–76).
- `npm run e2e:contract-report`: 98/102 operation có happy path. Bốn operation ảnh đã ra khỏi cả hai bảng. Còn lại, ngoài phạm vi ticket này: `AdminProductOptionController_updateColor_v1`, `AdminStaffController_findOne_v1`, `ProductController_findOneBySlug_v1` (chưa gọi) và `ProductController_findOneVariant_v1` (chỉ có status ≥ 400).
- `npm run lint`, `npm run typecheck`: đạt.
