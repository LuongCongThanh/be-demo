---
status: done
pr: #119
blocked-by: []
---

# Tồn kho và điều chỉnh Staff

## Yêu cầu

**What to build:** Staff hoặc Admin có thể kiểm soát Tồn kho một Kho một cách nhất quán và ngăn mọi điều chỉnh tạo oversell.

- [x] Dữ liệu Tồn kho thuộc mô-đun inventory và trả OnShelf, reserved, available.
- [x] Điều chỉnh tăng hoặc giảm bắt buộc lý do; mọi thay đổi tạo movement có actor và before/after.
- [x] Điều chỉnh giảm không vượt AvailableQuantity và trả giới hạn tối đa khi bị từ chối.
- [x] Kiểm kê lưu snapshot Tồn kho/Hàng chờ xuất; confirmation tính lại chênh lệch từ Tồn kho + Hàng chờ xuất hiện tại.
- [x] Giao dịch lock inventory và movement/count được tạo trong transaction.

## Kế hoạch

### Guide 27 (`guide.md`)

- `GET /api/v1/admin/inventory/:variantId`
- `POST /api/v1/admin/inventory/:variantId/adjust`
- `POST /api/v1/admin/inventory/:variantId/counts`
- `POST /api/v1/admin/inventory/counts/:countId/confirm`

### Plan 27: Tồn kho (`plan.md`)

- [x] Thêm inventory movements và stock counts.
- [x] Lock inventory rows for adjustments/count confirmation.
- [x] Enforce non-negative and available decrease limits.
- [x] Expose Staff/Admin inventory APIs.

## Kết quả

### Report 27 (`report.md`)

#### Đã làm

- Inventory availability.
- Atomic Staff/Admin adjustment with movement audit.
- Stock count snapshot and confirmation recalculation using on-shelf plus awaiting-dispatch quantity; reductions cannot exceed available stock.

#### Kiểm chứng

- Inventory unit: 5/5 pass, including awaiting-dispatch discrepancy and maximum decrease checks.
- Typecheck: pass.

### Metric 27 (`metric.md`)

| Hạng mục       | Kết quả  |
| -------------- | -------- |
| Inventory unit | 3/3 pass |
| Typecheck      | Pass     |
