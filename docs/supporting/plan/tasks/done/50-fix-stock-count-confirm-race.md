---
status: done
pr: #145
blocked-by:
  - 41-migrate-inventory
---

# Sửa race khi xác nhận phiếu kiểm kê

## Yêu cầu

**Blocked by:** 41-migrate-inventory

**What to build:** Hai request `POST /admin/inventory/counts/:countId/confirm` đồng thời cho cùng một phiếu chỉ được điều chỉnh tồn kho và ghi `inventory_movements` **một lần**. Người dùng chốt ngày 2026-11-27: sửa ngay sau task 41, trước task 42.

**Nguồn:** `docs/supporting/plan/tasks/done/41-migrate-inventory/report.md` mục "Ghi nhận, không sửa".

### Hiện trạng

`AdminInventoryService.confirmCount` (`src/modules/inventory/application/admin-inventory.service.ts`) đọc phiếu và kiểm `confirmedAt` **trước** khi khoá dòng `inventory`, sau khoá không đọc lại. Request thứ hai chờ khoá, rồi dùng `physicalCount` cũ để tính delta lần nữa: tồn bị điều chỉnh hai lần, movement bị ghi trùng.

### Việc cần làm

1. Trong cùng `TransactionRunner.run()`: khoá dòng phiếu kiểm kê (hoặc dòng `inventory` trước), rồi đọc lại phiếu và kiểm `confirmedAt` sau khoá. Phiếu đã xác nhận thì trả đúng lỗi/response mà request xác nhận lần hai hiện đang nhận (đọc code để giữ nguyên message và status).
2. Giữ thứ tự khoá nhất quán với `getAvailability({ lockForUpdate })` (theo `variant_id` tăng dần) để không tạo deadlock mới.
3. Chỉ sửa trong `src/modules/inventory/`; đi qua `InventoryRepository`, không dùng Prisma ngoài `infrastructure/`.

### Tiêu chí nghiệm thu

- [ ] Test chứng minh hai lần xác nhận đồng thời chỉ tạo một movement và tồn kho chỉ đổi một lần (test hồi quy cho bug được phép; ưu tiên test trên PostgreSQL thật trong `test/system/`).
- [ ] Request xác nhận đơn lẻ giữ nguyên response, status, message; Swagger diff rỗng.
- [ ] `npm run build`, `typecheck`, `lint`, `lint:boundaries:check`, `test`, `test:e2e` đạt.
- [ ] `report.md`: nguyên nhân, cách sửa, kết quả test.

## Kết quả

### Report: task 50, sửa race khi xác nhận phiếu kiểm kê (`report.md`)

#### Nguyên nhân

`AdminInventoryService.confirmCount` đọc phiếu và kiểm `confirmedAt` trước khi khoá dòng `inventory`, và không đọc lại sau khoá. Hai request đồng thời cùng thấy phiếu chưa xác nhận; request thứ hai chờ khoá rồi dùng `physicalCount` cũ để tính delta lần nữa, nên tồn bị điều chỉnh hai lần và `inventory_movements` bị ghi trùng.

#### Cách sửa

Trong cùng `TransactionRunner.run()`: đọc phiếu (trả ngay nếu đã xác nhận, như trước) → khoá dòng `inventory` của biến thể (`findLevels(..., { lockForUpdate: true })`) → **đọc lại phiếu sau khoá** → nếu đã xác nhận thì trả phiếu đó. Request thứ hai vì vậy nhận đúng response như lần xác nhận tuần tự thứ hai (cùng phiếu đã xác nhận, cùng status), không ghi gì thêm. Chỉ khoá một dòng `inventory` nên thứ tự khoá không đổi so với `findLevels` (`variant_id` tăng dần); không có deadlock mới. Không đổi port, không đổi Prisma/SQL, không đổi Swagger.

#### Test

- Unit (`admin-inventory.service.spec.ts`): thêm test "phiếu đã được request song song xác nhận": lần đọc đầu cũ (chưa xác nhận), lần đọc sau khoá đã xác nhận, không gọi `setQuantity`/`addMovement`/`confirmStockCount`. Đã xác nhận đỏ khi bỏ bản sửa, xanh khi có.
- E2E trên PostgreSQL thật (`test/system/stock-count-confirm-race.e2e-spec.ts`): hai `confirmCount` song song cho một phiếu chỉ đổi tồn một lần và tạo một movement; confirm tuần tự lần hai trả lại phiếu đã xác nhận. **Chưa chạy được cục bộ**: DB dev thiếu bảng `inventory_movements` (và cột `users.interface_locale`), không được migrate; không tạo được database tạm (không có quyền). Chưa quan sát được test đỏ trên DB thật; CI chạy trên DB mới.

#### Sửa theo code review

- Unit test đọc-lại-sau-khoá khẳng định thứ tự bằng `mock.invocationCallOrder`: lần `findStockCount` thứ hai chạy sau `findLevels(..., { lockForUpdate: true })` và lần đầu chạy trước nó.
- Thêm lớp bảo vệ ở repository: `confirmStockCount` dùng `updateMany({ where: { id, confirmedAt: null } })` rồi đọc lại; không cập nhật được dòng nào thì trả `null`. `confirmCount` gọi bước này **trước** `setQuantity`/`addMovement` và, khi nhận `null`, trả phiếu đã lưu (cùng response như đường đọc lại), nên không ghi gì thêm. Response/status không đổi. Fake repository trong unit spec thêm test cho nhánh `null`.
- `docs/canonical/architecture/modules/inventory.md` §5.1 và §3: sửa mã lỗi (`ConflictError` -> `409`, không phải `422`), tên bảng/cột (`inventory`, `quantity`, `inventory_stock_counts`). Mục §2 vẫn liệt kê `inventory_levels`/`warehouses`/`stock_counts` (mô hình cũ), không thuộc phạm vi task này.
- E2E: mỗi test tự đặt tồn kho và phiếu (`resetStock`), không phụ thuộc test trước; `afterAll` dọn trong `try/finally` để `app.close()` luôn chạy. Đã đối chiếu fixture với `prisma/schema/*.prisma` và migrations (cột bắt buộc, enum `AccountType`, FK `users`/`product_variants`); vẫn chưa chạy được cục bộ, CI chạy trên DB mới.
