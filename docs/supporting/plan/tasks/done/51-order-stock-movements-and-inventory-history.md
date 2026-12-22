---
status: done
pr: #336
blocked-by:
  - 46-migrate-checkout
---

# Movement khi trừ kho cho đơn, danh sách Tồn kho và lịch sử biến động

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 65; ngày 2026-12-21: phần inventory của Ticket 73 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 51 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**Blocked by:** 46-migrate-checkout

**What to build:** Mỗi lần trừ tồn kho cho đơn hàng (`InventoryService.commitStockForOrder`) ghi một dòng `inventory_movements` cho mỗi variant, lý do gắn với mã đơn hàng, để sổ movement khớp với số tồn. Người dùng chốt ngày 2026-11-27; làm sau task 46 vì task 41 và 46 chỉ refactor, không đổi hành vi.

**Nguồn:** [Ticket 41, mục Kết quả](41-migrate-inventory.md#kết-quả), mục "Sửa theo code review".

### Hiện trạng

`adjust` và `confirmCount` ghi movement; checkout (và `commitStockForOrder` chép theo checkout) trừ `inventory.quantity` mà không ghi movement.

### Việc cần làm

1. Trong `commitStockForOrder`, sau mỗi lần trừ thành công, ghi movement (số lượng âm, `quantityBefore`/`quantityAfter` theo cách `adjust` đang ghi) trong cùng giao dịch, qua `InventoryRepository`.
2. Chọn giá trị `reason`/tham chiếu đơn hàng theo schema `inventory_movements` hiện có. Nếu schema không có chỗ cho mã đơn hàng mà phải thêm cột/migration, dừng lại hỏi người dùng.
3. Cập nhật `docs/canonical/architecture/modules/inventory.md`.

### Tiêu chí nghiệm thu

- [x] Đặt hàng thành công tạo đúng một movement mỗi variant; đặt hàng thất bại vì thiếu hàng không tạo movement nào.
- [x] Response checkout không đổi; Swagger diff rỗng.
- [x] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt.
- [x] `report.md` ghi lựa chọn `reason` và kết quả.

### Phần gộp từ Ticket 65: Danh sách Tồn kho và lịch sử biến động cho Back-office

**Blocked by:** 58-e2e-ci-gate

**What to build:** Hai API đọc cho màn Tồn kho của CMS: danh sách theo Biến thể (Tồn kho, Giữ hàng, Hàng chờ xuất, Số lượng bán được; tìm theo SKU hoặc tên Sản phẩm; lọc Số lượng bán được dưới ngưỡng), và sổ biến động (lọc, phân trang). Đây là Feature, không phải nền móng. Chặn bởi 51 vì sổ biến động phải gồm movement của đơn hàng.

**Nguồn:** US-701, US-702 (`docs/canonical/business/03-user-stories.md`), BR-INV-02, BR-INV-09, BR-INV-10; bảng API ở `docs/canonical/architecture/modules/inventory.md` mục 4.

#### Hiện trạng

- `src/modules/inventory/` chỉ có `GET /admin/inventory/:variantId` (trả `onShelfQuantity` = `inventory.quantity`, `reservedQuantity`, `availableQuantity`, `maximumDecrease`), adjust, counts, confirm. Controller dùng chuỗi `@ApiTags('Inventory')`, chưa qua `API_TAGS`.
- `inventory_movements` hiện có `reason` (text tự do), `quantity_delta`, before/after, `actor_user_id`, `created_at`; chưa có `type` hay `order_id` như schema đích (`docs/canonical/architecture/11-database.md` mục 4.5). Task 51 quyết định cách gắn mã đơn.
- Chiều gọi giữa module (`docs/canonical/conventions/module-architecture-conventions.md` mục 7): `catalog → inventory` được, `inventory` không gọi module nghiệp vụ nào. Danh sách cần SKU, tên Sản phẩm, size, màu (bảng của `catalog`), nên `inventory` không tự lấy được; sổ biến động cần tên người thực hiện (bảng `users`, xem ticket 57).

#### Quyết định đã chốt (2026-12-02)

Ticket 03 "Xử lý chỗ thiếu của Tier 1":

- **Nhập kho** là một lý do của Điều chỉnh tồn kho (GLOSSARY), không có operation riêng: `POST /admin/inventory/{variantId}/adjust` với `delta > 0` và lý do `RECEIPT`.
- **Lý do điều chỉnh** là danh sách cố định: `RECEIPT` (nhập kho), `DAMAGED` (hàng lỗi), `SAMPLE` (hàng mẫu), `COUNT_CORRECTION` (kiểm kê), `OTHER` (bắt buộc kèm ghi chú). Đổi `AdjustInventoryDto.reason` từ string tự do sang enum là Breaking Change; chưa consumer nào gọi endpoint này. Đóng câu hỏi mở ở `docs/canonical/architecture/modules/inventory.md` §9.
- **BR-INV-11:** giảm vượt Số lượng bán được vẫn trả 409 như hiện tại, không thêm field vào `ErrorResponseDto`. CMS lấy `maximumDecrease` từ `GET /admin/inventory/{variantId}`; ticket này khai schema response cho endpoint đó.
- **Tên trường (bước 2):** đổi `onShelfQuantity` thành `stockQuantity` (GLOSSARY: Tồn kho = `Stock`). Field chưa có trong contract (response 200 không có schema), nên không phải Breaking Change.
- **Schema (bước 4):** thêm cột `type` và `order_id` vào `inventory_movements` (cùng task 51); không phải dừng lại hỏi.
- **Người thực hiện:** sổ biến động trả `actorUserId` và `actorName`; tên lấy qua service public của `identity` (ticket 57), không đọc thẳng `users`.
- **Quyền (bước 5):** thêm `OPERATIONS_INVENTORY_VIEW` và `OPERATIONS_INVENTORY_MANAGE`, thay `CATALOG_PRODUCT_*` cho mọi endpoint tồn kho (đọc, adjust, counts, confirm).

#### Việc cần làm

1. **Chọn chỗ ghép dữ liệu, trước khi viết code.** Trình bày phương án cho người dùng chọn, rồi ghi quyết định (ADR nếu thêm chiều gọi mới; nếu không thì cập nhật `docs/canonical/architecture/modules/inventory.md` và `docs/canonical/architecture/01-system.md`). Phương án gợi ý:
   - (a) `catalog` phục vụ danh sách: lọc, tìm, sắp, phân trang Biến thể, gọi `InventoryService` lấy mức tồn của trang. Lọc dưới ngưỡng: `InventoryService` trả tập `variantId` có Số lượng bán được dưới ngưỡng, `catalog` lọc giao.
   - (b) `inventory` trả số liệu theo `variantId`, CMS tự ghép với `GET /admin/products` (đẩy việc ghép sang client).
   - Không chọn cách đọc thẳng bảng của module khác bằng SQL: trái quy tắc sở hữu bảng (ADR 0015).
2. **Tên trường.** Đổi `onShelfQuantity` thành `stockQuantity` ở `GET /admin/inventory/:variantId` và danh sách mới; khai Response DTO cho `GET /admin/inventory/:variantId` (gồm `maximumDecrease`). Đổi `AdjustInventoryDto.reason` sang enum lý do và thêm `note` (bắt buộc khi `OTHER`), theo "Quyết định đã chốt".
3. **`GET /api/v1/admin/inventory`** (đường dẫn theo bảng API của `inventory.md`): query kế thừa `PaginationDto`, thêm `q` (một phần SKU hoặc tên Sản phẩm, không phân biệt hoa thường và dấu, cùng cách `product-search.query.ts`), `availableBelow` (số nguyên ≥ 0; không gửi thì không lọc; mặc định 5 là của form CMS, không phải của API, US-702 AC2). Mỗi dòng: `variantId`, `sku`, `productId`, `productName`, size và màu (id, mã, tên), trạng thái Biến thể, Tồn kho, Giữ hàng, Hàng chờ xuất, Số lượng bán được (BR-INV-02). Envelope `{ data, meta }`, sắp `sku` tăng dần với tie-breaker `id` (api-rules R9). Lọc và phân trang làm trong DB, không lọc trên bộ nhớ sau khi phân trang.
4. **`GET /api/v1/admin/inventory/movements`**: khai **trước** route `:variantId` để không bị bắt nhầm. Query kế thừa `PaginationDto`, thêm `variantId` (UUID), `from`, `to` (date-time, `to` không tính), và `type`. Nếu task 51 chưa thêm `type`/`order_id` theo `11-database.md` mục 4.5 thì ticket này thêm (đã chốt, không phải hỏi). Mỗi dòng: `id`, `createdAt`, `variantId`, `sku`, `type`, `quantityDelta`, before/after, `reason`, `note`, mã đơn khi có, `actorUserId`, `actorName` (qua service public của `identity`). Sắp `createdAt` giảm dần, tie-breaker `id`. Sửa dòng `/admin/inventory/:variantId/movements` trong `inventory.md` cho khớp.
5. **Quyền:** thêm `OPERATIONS_INVENTORY_VIEW` (đọc, danh sách, sổ biến động) và `OPERATIONS_INVENTORY_MANAGE` (adjust, counts, confirm), thay `CATALOG_PRODUCT_*` trên mọi endpoint tồn kho. Thêm cả hai vào `STAFF_PERMISSIONS` (`src/security/contracts/role-permissions.ts`), theo dòng "Nhập kho, điều chỉnh Tồn kho" và "Kiểm kê" (✅) của `docs/canonical/business/02-actors-permissions.md` §3.2. Ticket 94 hoãn phần này sang đây: tới khi 65 merge, Staff vẫn `403` ở adjust, counts, confirm. Cập nhật `role-permissions.spec.ts` cho hai dòng ✅ này. Thêm giá trị enum là thay đổi contract; đổi Quyền của endpoint đã có ghi vào `report.md`.
6. **Theo convention:** Response DTO allow-list, `@ApiOperation`, `@ApiOkResponse({ type })`, `@ApiErrorResponses(400, 401, 403)`, `@ApiTags(API_TAGS.<X>.name)` (thêm tag vào `src/common/swagger/api-tags.ts` với cùng tên `Inventory` để contract không đổi tag); Persistence Port và adapter Prisma ở `infrastructure/`; `npm run lint:boundaries:check` xanh.
7. **Contract:** `npm run openapi:write`, commit `docs/openapi/openapi.json`. Thêm endpoint là thay đổi không phá vỡ (Contract Version tăng patch khi merge vào `dev`). CMS chỉ dùng sau khi Contract Version được phát hành ([git-flow.md](../../../../agents/git-flow.md#contract-version)).
8. Cập nhật `docs/canonical/architecture/modules/inventory.md` và dòng `BR-INV-09`, US-702 trong `docs/canonical/testing/traceability.md`.

#### Tiêu chí nghiệm thu

- [x] Quyết định ở bước 1 được người dùng chọn và ghi lại trước khi code (bước 2 đã chốt ngày 2026-12-02).
- [x] E2e: adjust với lý do ngoài danh sách 400; `OTHER` thiếu `note` 400; Staff adjust được (Quyền `OPERATIONS_INVENTORY_MANAGE`).
- [x] Unit test cho service (lọc ngưỡng, tìm, tính Số lượng bán được) với fake Port.
- [x] E2e `test/admin/inventory/inventory-list.e2e-spec.ts` (builder của ticket 58): happy path từng endpoint; `q` theo SKU, theo tên có dấu và không dấu; `availableBelow` có tính Giữ hàng; Hàng chờ xuất từ một đơn COD thật; phân trang không trùng không sót; sổ biến động có movement của adjust, Kiểm kê và đơn COD (task 51), lọc `variantId` và khoảng ngày; 401; 403 cho Khách hàng; 400 cho `limit` 101, `availableBelow` âm, `from` sai định dạng.
- [x] `npm run e2e:contract-report` không còn hai operation mới ở bảng (a) hay (b).
- [x] `docs/openapi/openapi.json` khớp `openapi:write`; không có Breaking Change ngoài enum lý do và Quyền đã chốt.
- [x] `npm run build`, `typecheck`, `lint`, `lint:boundaries:check`, `test`, `test:e2e`, `format:check` đạt.
- [x] `report.md` ghi quyết định bước 1, các Breaking Change (enum lý do, Quyền) và kết quả.

### Phần gộp từ Ticket 73: `variantId` và `countId` không phải UUID

> Gộp ngày 2026-12-21 theo [map COD quyết định 15](../../initiatives/five-day-cod-slice/map.md): cùng sửa `inventory.controller.ts` với ticket này. Phần `addressId` vẫn ở [Ticket 73](../todo/73-non-uuid-path-params.md).

**Nguồn:** phát hiện ở ticket [61](61-inventory-http-e2e.md); cùng loại lỗi với [72](105-remove-guest-checkout.md).

**Lỗi:** `GET /admin/inventory/not-a-uuid`, `POST /admin/inventory/not-a-uuid/adjust`, `POST /admin/inventory/not-a-uuid/counts`, `POST /admin/inventory/counts/not-a-uuid/confirm` trả 500: `inventory.controller.ts` không có `ParseUUIDPipe` cho `variantId` và `countId`, Prisma ném lỗi định dạng UUID.

**Việc cần làm:** thêm `ParseUUIDPipe` cho hai param (hoặc map lỗi định dạng thành 404 theo quy ước API), cập nhật contract nếu response đổi. Bỏ `it.skip` của case "a variantId or countId that is not a UUID…" trong `test/admin/inventory/inventory.e2e-spec.ts` (sửa kỳ vọng nếu chọn 400). Áp dụng cho cả route mới `GET /admin/inventory/movements` (`variantId` trong query).

#### Tiêu chí nghiệm thu

- [x] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

- PR #336. Đặt đơn COD ghi mỗi Biến thể một movement `SALE` gắn `order_id`, `actor_user_id` null, trong cùng giao dịch trừ kho (BR-INV-09). Bảng `inventory_movements` có `type` (7 giá trị của 11-database §4.5), `reason` theo danh sách cố định, `note`, `order_id` (FK `RESTRICT`); migration `20261221100000_inventory_movement_type_and_order` chuyển movement cũ (Kiểm kê → `STOCK_COUNT`/`COUNT_CORRECTION`, còn lại → `ADJUSTMENT`/`OTHER`, `note` = lý do cũ).
- `GET /admin/inventory`: tìm `q` theo SKU hoặc tên Sản phẩm không phân biệt hoa thường, dấu; `availableBelow` (Số lượng bán được nhỏ hơn số này); phân trang trong DB, sắp `sku`, `id`; dòng có Giữ hàng và Hàng chờ xuất. `GET /admin/inventory/movements`: mới nhất trước, lọc `variantId`, `from`, `to` (không tính), `type`; kèm `sku`, `actorName`.
- Bước 1 chọn (c): `inventory` đọc `catalog` và `user-profile` qua Port `VariantDirectory`, `ActorDirectory`, ghép ở `src/composition/inventory-directories.module.ts` ([ADR 0035](../../../../canonical/adr/0035-inventory-reads-catalog-and-profile-through-ports.md)).
- Breaking Change: adjust nhận `reason` ∈ `RECEIPT`/`DAMAGED`/`SAMPLE`/`COUNT_CORRECTION`/`OTHER` và `note` (bắt buộc khi `OTHER`); `onShelfQuantity` → `stockQuantity`, `availableQuantity` không âm; route Tồn kho dùng `OPERATIONS_INVENTORY_VIEW`/`MANAGE` (Admin, Staff). `variantId`, `countId` không phải UUID trả 400 (phần gộp từ Ticket 73).
- Kiểm: unit 838/838, e2e 545 passed / 5 skipped, TC-INV-001..011, `scripts/check-migrate-drift.sh` rỗng. Báo cáo giao Ticket: `.delivery/tickets/51-order-stock-movements-and-inventory-history/`.

Còn lại:

- `CANCEL_RESTOCK` do Khách hàng huỷ đơn COD ghi ([Ticket 30](30-buyer-orders-view-and-cod-cancel.md)); `RETURN_RESTOCK`, `RETURN_TO_SENDER` có trong enum, chưa luồng nào ghi: [Ticket 34](../todo/34-returns-refunds.md).
