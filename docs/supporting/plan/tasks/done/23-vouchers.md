---
status: done
pr: #92
blocked-by: [22-sale-prices]
labels: [ready-for-agent]
---

# Spec 23: Voucher (back-office)

## Yêu cầu

Branch: `feature/vouchers` · Slice B2. Không viết test mới (Phase 7); xác minh bằng typecheck, lint, build, Swagger và chạy tay.

### Problem Statement

Chưa có Voucher (US-901): Admin không tạo, sửa hay vô hiệu hoá được mã giảm giá. Áp mã khi đặt đơn và đếm lượt dùng thuộc slice C (cần Đơn hàng).

### Solution

- Module `voucher`, bảng `vouchers` (enum `VoucherType` PERCENT/FIXED) với CHECK: mã in hoa, % 1–100, mức tối đa chỉ cho %, giới hạn > 0, kết thúc sau bắt đầu.
- Quyền `PRICING_VOUCHER_VIEW/MANAGE`, cấp cho Admin trong migration.
- `GET /admin/vouchers` (tìm theo mã, lọc trạng thái ACTIVE/UPCOMING/ENDED/EXHAUSTED/DISABLED), `GET/PATCH/DELETE /admin/vouchers/:id`, `POST /admin/vouchers`.
- BR-VCH-11 (mới): mã không đổi; chưa dùng thì sửa, xoá được; đã dùng chỉ đổi kết thúc, tổng lượt (≥ đã dùng), lượt mỗi người, bật/tắt.
- Sau khi merge: tag `openapi-v0.7.0`.

### Acceptance criteria

- Mã gửi chữ thường được lưu in hoa; trùng mã (kể cả khác hoa thường) → 409.
- % > 100, FIXED kèm mức tối đa, kết thúc trước bắt đầu, mã sai dạng → 400.
- Đã có lượt dùng: sửa giá trị → 409; tổng lượt dưới số đã dùng → 400; xoá → 409; vô hiệu hoá → DISABLED.

## Kết quả

### Report 23 (`report.md`)

- **PR:** #92
- **Ngày merge:**

#### Đã làm

- Model `Voucher`, enum `VoucherType`, migration `20261114090000_vouchers` (CHECK theo BR-VCH-03/04/09, cấp 2 Quyền cho Admin).
- `modules/voucher`: `AdminVoucherService` + controller; trạng thái tính lúc request (`voucherStatus`) và điều kiện lọc tương ứng (`voucherStatusWhere`, so `used_count` với `total_limit` bằng field reference).
- BR-VCH-11, US-901 AC3, `modules/pricing.md` §4.

#### Kiểm tay (API local, DB docker throwaway)

- Tạo `sale…` → lưu `SALE…`, ACTIVE; tạo lại bằng chữ hoa → 409.
- % 120, FIXED kèm `maxDiscount`, mã "a b", kết thúc trước bắt đầu → 400.
- Voucher sắp diễn ra (UPCOMING); chưa dùng: đổi sang PERCENT 15% tối đa 40.000 → 200; `type: null` → 400; gửi `code` → 400.
- Lọc: `q`, `status=ACTIVE`, `UPCOMING`, `EXHAUSTED`, `DISABLED` đúng.
- Giả lập 3 lượt dùng (sửa `used_count` trong DB): sửa `value`, `minSubtotal` → 409; `totalLimit: 2` → 400; `totalLimit: 3`, `perBuyerLimit: 2`, kéo dài kết thúc → 200, trạng thái EXHAUSTED; xoá → 409; tắt → DISABLED. Xoá Voucher chưa dùng → 204.

#### Lệch so với spec và rủi ro còn lại

- Chưa có `voucher_usages`; `used_count` luôn 0 cho tới slice C.
- Review (`/code-review`): sửa và xoá giờ chạy trong transaction có `SELECT … FOR UPDATE` (không đua với lượt dùng ở slice C); trường gửi lại giá trị cũ không bị coi là đổi (form gửi cả object vẫn bật/tắt được Voucher đã dùng — đã kiểm); đổi sang FIXED tự bỏ `maxDiscount`; `_`, `%` trong từ khoá tìm là ký tự thường; PATCH rỗng không ghi; `11-database.md` §4.3 cập nhật theo bảng thật.
- Thay đổi Voucher chưa ghi audit log.
