---
status: ready-for-agent
pr:
blocked-by:
  - 58-e2e-ci-gate
---

# E2e cho Giỏ hàng

**Blocked by:** 58-e2e-ci-gate

**What to build:** E2e cho 9 operation của tag `Cart`: giỏ Khách vãng lai, giỏ Khách hàng, thêm/sửa/xoá dòng, gộp giỏ khi đăng nhập, giới hạn số lượng và lỗi khả dụng. Không đổi code trong `src/`.

**Nguồn:** BR-CRT-01 đến BR-CRT-05, BR-INV-03 (`docs/business/04-business-rules.md`), ADR 0009 (khoá dòng `carts`); Feature F08 trong workspace `docs/business-implementation/features.md` ("API published, unit tests only").

Work Item: `P0-TST-BE-CART` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Hiện trạng

- Chỉ có unit test (`src/modules/cart/application/cart.service.spec.ts`). Route: `src/modules/cart/storefront/controllers/cart.controller.ts`.
- Giỏ vãng lai nhận diện bằng header `X-Cart-Session` (giá trị là `sessionId` trả trong body), **không phải cookie**, và header này chưa khai trong contract. Không gửi header thì mỗi lần gọi tạo một giỏ mới. `POST /cart/merge` thiếu header trả 400.
- Route `/cart/me*` và `/cart/merge` dùng `@AuthorizeAccountType('CUSTOMER')`. Param `itemId` không có `ParseUUIDPipe`.
- Số lượng: DTO chặn 1–10; service chặn tổng vượt 10 hoặc vượt Số lượng bán được bằng 409 `Cart quantity is capped at N`; Biến thể hết hàng 409; Biến thể không `ACTIVE` 404.
- Giỏ vãng lai hết hạn hoặc đã gộp: `getGuestCart` tạo giỏ mới với **cùng** `sessionId`, trong khi `carts.session_id` là unique. Có thể trả 409 thay vì giỏ trống. Test phải làm rõ.

## Phạm vi

Theo mục "Quy ước cho 59–64" của [ticket 58](../../done/58-e2e-ci-gate/spec.md). File: `test/storefront/cart/cart.e2e-spec.ts` (vãng lai và Khách hàng), `test/storefront/cart/cart-merge.e2e-spec.ts`. Biến thể và tồn kho qua `catalog-fixtures.ts`, tài khoản qua `test-accounts.ts`. Helper gửi `X-Cart-Session` chỉ ticket này cần, để trong spec. Status thành công lấy theo contract (`POST` không có `@HttpCode` trả 201).

### Giỏ vãng lai

- [ ] `GET /cart` không header: giỏ mới, `sessionId` khác null, `items` rỗng, `subtotal` 0, `expiresAt` ≈ now + 30 ngày (BR-CRT-02). Gọi lại với header: cùng giỏ, `expiresAt` được gia hạn.
- [ ] `POST /cart/items`: dòng có `unitPrice` bằng Giá áp dụng hiện tại; thêm lại cùng Biến thể thì cộng dồn.
- [ ] BR-INV-03: thêm vào giỏ không đổi `inventory.quantity` và `reserved_quantity`.
- [ ] BR-CRT-05: tổng vượt 10 trả 409; `quantity` 0, 11, số lẻ, thiếu `variantId`, `variantId` không phải UUID trả 400.
- [ ] Khả dụng: tồn 0 trả 409; vượt Số lượng bán được trả 409 kèm mức tối đa; Biến thể hoặc Sản phẩm `DRAFT`/`ARCHIVED` và Biến thể không tồn tại trả 404. Giỏ không đổi sau mỗi lần bị từ chối.
- [ ] `PATCH /cart/items/:itemId`: đổi số lượng; vượt Số lượng bán được 409; dòng của giỏ vãng lai khác 404.
- [ ] `DELETE /cart/items/:itemId`: xoá dòng; xoá lần hai 404.
- [ ] BR-CRT-04: đổi giá Biến thể qua `PATCH /admin/products/:id/variants/:variantId` thì `GET /cart` trả giá mới và `priceChanged: true`.
- [ ] BR-CRT-02: đặt `expires_at` của giỏ về quá khứ bằng Prisma, gọi `GET /cart` với `sessionId` đó: kỳ vọng giỏ trống mới. Nếu trả lỗi, xử lý theo quy ước "test lộ lỗi".
- [ ] ADR 0009: hai `POST /cart/items` song song cùng giỏ, cùng Biến thể, mỗi request 6: một 201, một 409; số lượng cuối là 6.

### Giỏ Khách hàng

- [ ] Không token 401; token Staff và Admin 403 cho cả 4 route `/cart/me*`.
- [ ] `GET /cart/me` tạo giỏ khi chưa có; hai lần đăng nhập (hai token) thấy cùng giỏ.
- [ ] Thêm, sửa, xoá dòng như giỏ vãng lai (một case mỗi thao tác, không lặp toàn bộ ma trận lỗi); `itemId` của giỏ vãng lai hay của Khách hàng khác trả 404.

### Gộp giỏ

- [ ] Không token 401; token Staff 403; thiếu `X-Cart-Session` 400; session không tồn tại, hết hạn hoặc đã gộp 404.
- [ ] BR-CRT-03: vãng lai {A: 2, B: 1}, Khách hàng {A: 3} → Khách hàng {A: 5, B: 1}, `warnings` rỗng, giỏ vãng lai `MERGED` trong DB.
- [ ] Cộng dồn vượt 10 hoặc vượt Số lượng bán được: số lượng bị chặn, `warnings` có `Quantity capped` với số lượng cuối.
- [ ] Biến thể trong giỏ vãng lai đã `ARCHIVED`: `warnings` có `Variant unavailable`, không thêm vào giỏ Khách hàng.
- [ ] Khách hàng chưa có giỏ: merge tạo giỏ.
- [ ] ADR 0009: hai `POST /cart/merge` song song cùng session: một thành công, một 404; số lượng chỉ cộng một lần.

## Lưu ý

- Storefront ticket 51 mô tả giỏ vãng lai bằng "cookie của Backend", còn API dùng header `X-Cart-Session` chưa có trong contract. Ticket này test hành vi hiện tại và ghi điểm lệch vào `report.md` như một câu hỏi mở cho người dùng (khai header trong contract hay chuyển sang cookie); không đổi code.
- Param `itemId` sai định dạng UUID: ghi status thực tế vào `report.md`; nếu là 500 thì xử lý theo quy ước "test lộ lỗi".

## Tiêu chí nghiệm thu

- [ ] Mọi case ở mục Phạm vi có test đạt, hoặc `it.skip` kèm ticket follow-up.
- [ ] `npm run e2e:contract-report` không còn operation tag `Cart` ở bảng (a) hay (b).
- [ ] Không đổi file trong `src/`; Swagger diff rỗng.
- [ ] `npm run lint`, `typecheck`, `test:e2e` đạt; CI xanh.
- [ ] `report.md` ghi kết quả, câu hỏi về header/cookie và lỗi tìm thấy.
