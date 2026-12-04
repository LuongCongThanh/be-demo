---
status: done
pr: #195
blocked-by: []
---

# Cập nhật thiết kế theo quy tắc sau giao hàng

**Blocked by:** —

**What to build:** Tài liệu kiến trúc và schema đích phản ánh các quy tắc nghiệp vụ chốt ngày 2026-11-29 (PR #157), để task 33 và 34 implement đúng mà không phải tự suy ra từ `docs/canonical/business`. Task này chỉ sửa tài liệu, không viết code hay migration.

**Nguồn:** BR-ORD-10, BR-ORD-11, BR-REF-04, BR-RET-01, BR-RET-03, BR-RET-05, BR-RET-06, BR-RET-10, BR-VCH-07; US-602 AC3, US-605 AC2, US-606, US-610; [05-order-lifecycle.md](../../../../../canonical/business/05-order-lifecycle.md) mục 4.8; ADR [0017](../../../../../canonical/adr/0017-store-fault-returns-without-replacement-orders.md), [0018](../../../../../canonical/adr/0018-cod-refund-without-stored-bank-account.md).

## Việc cần làm

1. **Đổi trả** ([`refunds-returns.md`](../../../../../canonical/architecture/modules/refunds-returns.md), [`11-database.md`](../../../../../canonical/architecture/11-database.md) mục 4.8):
   - Thêm cột `reason` enum `defective`/`wrong_item`/`changed_mind` (NN) trên `returns`, sửa được đến khi `accepted`/`rejected`, có audit.
   - Quyết định giữ hay bỏ cột `return_shipping_paid_by`: nay suy ra được từ `reason` (BR-RET-06). Ghi lựa chọn và lý do.
   - Điều kiện chọn dòng giảm trên 50% phụ thuộc `reason` (BR-RET-03); hạn 7 ngày tính theo thời điểm Staff tạo yêu cầu (BR-RET-01).
2. **Hoàn tiền COD** (`refunds`): thêm chỗ lưu mã giao dịch chuyển khoản và 4 số cuối tài khoản nhận; ghi rõ không có cột số tài khoản đầy đủ (ADR 0018).
3. **Sửa thông tin giao hàng** ([`ordering.md`](../../../../../canonical/architecture/modules/ordering.md)):
   - Use case và endpoint back-office cho BR-ORD-10, cùng điều kiện với T9 (Vận đơn không `creating`/`creation_unknown`/đã tạo).
   - Tra cứu Khách vãng lai dùng số điện thoại hiện tại của đơn; lượt dùng Voucher lưu số lúc đặt, tách khỏi số liên hệ hiện tại (kiểm tra `voucher_usages` hoặc nơi đang đếm BR-VCH-07).
   - Audit giá trị cũ và mới.
4. **Lịch sử Hoàn hàng COD** (BR-ORD-11): cách đếm số đơn `RETURNED_TO_SENDER` theo số điện thoại liên hệ trên chi tiết đơn back-office, kèm index nếu cần.
5. Cập nhật tiêu chí nghiệm thu của task [33](../../todo/33-staff-order-operations/spec.md) (US-602 AC3, US-610) và [34](../../todo/34-returns-refunds/spec.md) (lý do Đổi trả, hoàn tiền COD) cho khớp thiết kế mới.

Nếu một điểm cần đổi quyết định nghiệp vụ đã chốt, dừng lại hỏi người dùng.

## Tiêu chí nghiệm thu

- [ ] Mỗi BR trong mục Nguồn được trỏ tới từ ít nhất một chỗ trong `docs/canonical/architecture/`.
- [ ] `11-database.md` có đủ cột, enum, ràng buộc cho mục 1–4; không có cột số tài khoản ngân hàng.
- [ ] Task 33 và 34 có tiêu chí nghiệm thu khớp thiết kế mới.
- [ ] `prettier --check` và kiểm tra link Markdown đạt.
