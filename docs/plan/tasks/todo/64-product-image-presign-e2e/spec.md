---
status: ready-for-agent
pr:
blocked-by:
  - 58-e2e-ci-gate
---

# E2e cho luồng ảnh Sản phẩm: presign, gắn, ảnh chính theo màu, xoá

**Blocked by:** 58-e2e-ci-gate

**What to build:** E2e cho luồng ảnh Sản phẩm đầy đủ: ký upload, gắn ảnh đã upload, đặt ảnh chính theo từng màu, xoá ảnh. Kho ảnh thay bằng stub cấu hình được. Không đổi code trong `src/`.

**Nguồn:** BR-CAT-05 (`docs/business/04-business-rules.md`); task 20 (tải ảnh lên Cloudinary); Feature F02 trong workspace `docs/business-implementation/features.md` ("no e2e for image presign").

Work Item: `P0-TST-BE-IMG` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Hiện trạng

- Route: `POST /admin/products/:id/images/presign`, `POST /admin/products/:id/images`, `PATCH` và `DELETE /admin/products/:id/images/:imageId` trong `src/modules/catalog/product/admin/controllers/`. Logic: `src/modules/catalog/product/application/admin-product-image.service.ts`. Port kho ảnh: `ImageStorage` (`src/infrastructure/storage/storage.port.ts`), bind `useExisting: CloudinaryClient`.
- `createTestApp` thay `CloudinaryClient` bằng hằng `FAKE_STORAGE` cố định: mọi key coi như đã upload JPEG 1 KB, không ghi lại gì. Không test được 422 hay việc xoá file.
- `test/admin/catalog/products.e2e-spec.ts` mục "images per color" đã test: gắn ảnh với key tự tạo, một ảnh chính mỗi màu, `PATCH isPrimary` hạ ảnh chính cũ, màu lạ 400, Staff 403. **Không viết lại** các case này. Chưa có test cho presign, xoá ảnh, 422, key của Sản phẩm khác.
- Ảnh chính chặn đồng thời bằng partial unique index; adapter trả 409.

## Phạm vi

Theo mục "Quy ước cho 59–64" của [ticket 58](../../done/58-e2e-ci-gate/spec.md). File: `test/admin/catalog/product-images.e2e-spec.ts`.

### Stub kho ảnh (ticket này sở hữu)

- `test/support/fake-image-storage.ts`: class `FakeImageStorage` kế thừa `ImageStorage`. Mặc định giống hệt `FAKE_STORAGE` hiện tại (`publicUrl` trả `null`, `signUpload` trả URL và `fields` cố định, `findImage` trả `{ bytes: 1024, format: 'jpg' }`, `destroy` thành công), để các spec khác không đổi kết quả. Cho đặt kết quả `findImage` theo từng key (kể cả `null`), cho `destroy` ném lỗi, và ghi lại các key đã ký và đã xoá.
- `createTestApp` dùng `new FakeImageStorage()` thay hằng `FAKE_STORAGE` và thêm option `imageStorage` để spec truyền instance của mình.

### Case

- [ ] Presign: 201 trả `uploadUrl`, `fields`, `expiresAt`, `storageKey` có tiền tố `products/<productId>/`; stub ghi nhận key đó.
- [ ] Presign 400: `contentType` `image/gif`, `size` 0, `size` vượt 5 MB. Sản phẩm không tồn tại 404. Không token 401. Staff 403.
- [ ] Gắn ảnh bằng key vừa presign: 201, ảnh có trong `GET /admin/products/:id`.
- [ ] Key presign cho Sản phẩm khác: 400.
- [ ] 422: stub báo key chưa upload; file quá 5 MB; định dạng không cho phép. Hai trường hợp sau stub ghi nhận đã xoá key; không có dòng ảnh nào được tạo.
- [ ] BR-CAT-05 ảnh chính theo màu: Sản phẩm có hai màu, mỗi màu một ảnh chính; đặt ảnh chính mới cho màu A không đổi ảnh chính của màu B.
- [ ] Ảnh chính đồng thời: hai request gắn ảnh `isPrimary: true` cùng màu chạy song song: cuối cùng đúng một ảnh chính cho (Sản phẩm, màu), không có 500.
- [ ] `PATCH` ảnh của Sản phẩm khác 404.
- [ ] Xoá: 204, dòng ảnh mất, stub ghi nhận đã xoá key. Stub `destroy` ném lỗi: vẫn 204 (best effort). Xoá lần hai 404. Staff 403.

## Tiêu chí nghiệm thu

- [ ] Mọi case ở mục Phạm vi có test đạt, hoặc `it.skip` kèm ticket follow-up.
- [ ] `npm run e2e:contract-report` không còn ở bảng (a) hay (b): `AdminProductController_presignImage_v1`, `_createImage_v1`, `_updateImage_v1`, `_removeImage_v1`.
- [ ] Mọi spec e2e khác vẫn đạt với `FakeImageStorage` mặc định.
- [ ] Không đổi file trong `src/`; Swagger diff rỗng.
- [ ] `npm run lint`, `typecheck`, `test:e2e` đạt; CI xanh.
- [ ] `report.md` ghi kết quả và lỗi tìm thấy.
