---
status: done
pr: #205
blocked-by:
  - 58-e2e-ci-gate
---

# E2e happy path cho 4 operation còn thiếu

## Yêu cầu

**Blocked by:** 58-e2e-ci-gate

**Nguồn:** checklist Backend của Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`): "Every operation of the latest Contract Version is exercised by at least one e2e test". Sau ticket 59–64, `npm run e2e:contract-report` còn 4 operation thiếu happy path.

### Phạm vi

- `AdminProductOptionController_updateColor_v1` (`PATCH /admin/colors/{id}`): đổi tên, hex, ẩn; mã giữ nguyên; Staff 403. Thêm vào `test/admin/catalog/admin-sizes-colors.e2e-spec.ts`.
- `AdminStaffController_findOne_v1` (`GET /admin/staff/{id}`): trả tài khoản Staff; id Admin hoặc không tồn tại 404. Thêm vào `test/admin/identity/admin-staff.e2e-spec.ts`.
- `ProductController_findOneBySlug_v1` (`GET /products/slug/{slug}`): Sản phẩm ACTIVE 200; slug của bản nháp 404.
- `ProductController_findOneVariant_v1` (`GET /products/{id}/variants/{variantId}`): Biến thể ACTIVE 200 (trước chỉ có ca 404). Hai ca trên thêm vào `test/storefront/catalog/products.e2e-spec.ts`.

Không đổi `src/`.

### Tiêu chí nghiệm thu

- [x] `npm run e2e:contract-report`: 102/102 operation có happy path, cả hai bảng rỗng.
- [x] `npm run lint`, `typecheck`, `test:e2e` đạt.

## Kết quả

### Report: 77 e2e happy path cho 4 operation còn thiếu (`report.md`)

- Thêm 4 ca vào 3 spec có sẵn (xem `spec.md`); không đổi `src/`, không tìm thấy lỗi.
- `npm run e2e:contract-report`: "Chưa được gọi (0)", "Chỉ có status ≥ 400 (0)", 102/102 operation có happy path (trước: 98/102).
- `npm run test:e2e`: 40 file đạt, 1 file skip; 305 test đạt, 9 skip (các case có task follow-up 69–74, 76). `npm run lint`, `typecheck` đạt.
