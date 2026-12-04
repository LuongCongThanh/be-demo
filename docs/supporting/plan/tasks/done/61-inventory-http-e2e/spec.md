---
status: done
pr: #198
blocked-by:
  - 58-e2e-ci-gate
---

# E2e HTTP cho Tồn kho

**Blocked by:** 58-e2e-ci-gate

**What to build:** E2e qua HTTP cho 4 operation tag `Inventory`: xem tồn của Biến thể, điều chỉnh, tạo và xác nhận phiếu Kiểm kê; lý do bắt buộc, giảm vượt Số lượng bán được, phân quyền. Không đổi code trong `src/`.

**Nguồn:** BR-INV-02, BR-INV-09, BR-INV-11, BR-INV-12 (`docs/canonical/business/04-business-rules.md`); US-701, US-703; Feature F10 trong workspace `docs/business-implementation/features.md` ("no HTTP e2e").

Work Item: `P0-TST-BE-INV` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Hiện trạng

- Route: `src/modules/inventory/admin/controllers/inventory.controller.ts`; logic: `src/modules/inventory/application/admin-inventory.service.ts`. `test/system/stock-count-confirm-race.e2e-spec.ts` gọi thẳng service, không qua HTTP; giữ nguyên.
- Quyền: `GET` cần `CATALOG_PRODUCT_VIEW`, ba route ghi cần `CATALOG_PRODUCT_MANAGE`. Vai trò `Staff` chỉ có quyền xem, nên Staff bị 403 khi điều chỉnh. `docs/canonical/business/02-actors-permissions.md` và cms#05/07 giao Tồn kho cho cả Staff: lệch này test theo code hiện tại và ghi vào `report.md`; quyết định Quyền `OPERATIONS_INVENTORY_*` thuộc ticket 65 hoặc ticket riêng.
- `delta` = 0 trả 409 (giữ status cũ, có comment trong service). `reason` cần ít nhất 3 ký tự.
- Param `variantId`, `countId` không có `ParseUUIDPipe`; `AllExceptionsFilter` không map Prisma `P2023`.
- Chưa có API đọc lịch sử movement (ticket 65): kiểm `inventory_movements` bằng Prisma.

## Phạm vi

Theo mục "Quy ước cho 59–64" của [ticket 58](../58-e2e-ci-gate/spec.md). File: `test/admin/inventory/inventory.e2e-spec.ts`. Biến thể qua `catalog-fixtures.ts`; tài khoản và Vai trò tuỳ biến qua `test-accounts.ts`. Giữ hàng dựng bằng cách đặt `reserved_quantity` qua Prisma; Hàng chờ xuất dựng bằng một đơn COD thật (`POST /checkout/quote` rồi `POST /checkout/orders/COD`), không chèn tay `awaiting_dispatch_items`.

- [ ] `GET /admin/inventory/:variantId`: trả `onShelfQuantity`, `reservedQuantity`, `availableQuantity`, `maximumDecrease` đúng công thức BR-INV-02; Biến thể không có dòng tồn 404; không token 401; Khách hàng 403; Staff 200.
- [ ] `POST /adjust` tăng: tồn tăng đúng `delta`, đúng một movement có `reason`, `quantityDelta`, before/after, `actorUserId` là người gọi (BR-INV-09).
- [ ] Validation: thiếu `reason` hoặc dưới 3 ký tự 400 (US-701 AC2); `delta` không nguyên 400; `delta` 0 409.
- [ ] BR-INV-11: tồn 5, giữ 2, `delta` −4 trả 409 với message chứa số tối đa 3; tồn và movement không đổi. `delta` −3 thành công, tồn còn 2.
- [ ] Quyền ghi: Staff 403; tài khoản nội bộ có Vai trò tuỳ biến chứa `CATALOG_PRODUCT_MANAGE` thành công.
- [ ] `POST /counts`: 201, phiếu chụp `onShelfAtCount`, `awaitingAtCount`, `discrepancy` = số đếm − tồn − Hàng chờ xuất; tồn chưa đổi. `physicalCount` âm hoặc không nguyên 400; Biến thể không tồn tại 404.
- [ ] BR-INV-12: đổi tồn giữa lúc tạo và lúc xác nhận phiếu thì chênh lệch tính theo tồn **lúc xác nhận**; movement có reason `Stock count confirmation <countId>`.
- [ ] BR-INV-12 với Hàng chờ xuất: sau một đơn COD 2 đơn vị, phiếu có số đếm = tồn + 2 xác nhận không đổi tồn.
- [ ] BR-INV-11 qua Kiểm kê: chênh lệch giảm vượt Số lượng bán được 409; phiếu vẫn chưa xác nhận, không có movement.
- [ ] Xác nhận lần hai (tuần tự) trả 200 cùng phiếu; hai request xác nhận song song qua HTTP đều 200, tồn đổi một lần, một movement.
- [ ] `countId` không tồn tại 404.
- [ ] `variantId`/`countId` sai định dạng UUID: ghi status thực tế; nếu 500 thì xử lý theo quy ước "test lộ lỗi".

## Tiêu chí nghiệm thu

- [ ] Mọi case ở mục Phạm vi có test đạt, hoặc `it.skip` kèm ticket follow-up.
- [ ] `npm run e2e:contract-report` không còn operation tag `Inventory` ở bảng (a) hay (b).
- [ ] Không đổi file trong `src/`; Swagger diff rỗng.
- [ ] `npm run lint`, `typecheck`, `test:e2e` đạt; CI xanh.
- [ ] `report.md` ghi kết quả, lệch quyền Staff và lỗi tìm thấy.
