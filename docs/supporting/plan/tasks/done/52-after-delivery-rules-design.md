---
status: done
pr: #195
blocked-by: []
---

# Cập nhật thiết kế theo quy tắc sau giao hàng

## Yêu cầu

**Blocked by:** —

**What to build:** Tài liệu kiến trúc và schema đích phản ánh các quy tắc nghiệp vụ chốt ngày 2026-11-29 (PR #157), để task 33 và 34 implement đúng mà không phải tự suy ra từ `docs/canonical/business`. Task này chỉ sửa tài liệu, không viết code hay migration.

**Nguồn:** BR-ORD-10, BR-ORD-11, BR-REF-04, BR-RET-01, BR-RET-03, BR-RET-05, BR-RET-06, BR-RET-10, BR-VCH-07; US-602 AC3, US-605 AC2, US-606, US-610; [05-order-lifecycle.md](../../../../canonical/business/05-order-lifecycle.md) mục 4.8; ADR [0017](../../../../canonical/adr/0017-store-fault-returns-without-replacement-orders.md), [0018](../../../../canonical/adr/0018-cod-refund-without-stored-bank-account.md).

### Việc cần làm

1. **Đổi trả** ([`refunds-returns.md`](../../../../canonical/architecture/modules/refunds-returns.md), [`11-database.md`](../../../../canonical/architecture/11-database.md) mục 4.8):
   - Thêm cột `reason` enum `defective`/`wrong_item`/`changed_mind` (NN) trên `returns`, sửa được đến khi `accepted`/`rejected`, có audit.
   - Quyết định giữ hay bỏ cột `return_shipping_paid_by`: nay suy ra được từ `reason` (BR-RET-06). Ghi lựa chọn và lý do.
   - Điều kiện chọn dòng giảm trên 50% phụ thuộc `reason` (BR-RET-03); hạn 7 ngày tính theo thời điểm Staff tạo yêu cầu (BR-RET-01).
2. **Hoàn tiền COD** (`refunds`): thêm chỗ lưu mã giao dịch chuyển khoản và 4 số cuối tài khoản nhận; ghi rõ không có cột số tài khoản đầy đủ (ADR 0018).
3. **Sửa thông tin giao hàng** ([`ordering.md`](../../../../canonical/architecture/modules/ordering.md)):
   - Use case và endpoint back-office cho BR-ORD-10, cùng điều kiện với T9 (Vận đơn không `creating`/`creation_unknown`/đã tạo).
   - Tra cứu Khách vãng lai dùng số điện thoại hiện tại của đơn; lượt dùng Voucher lưu số lúc đặt, tách khỏi số liên hệ hiện tại (kiểm tra `voucher_usages` hoặc nơi đang đếm BR-VCH-07).
   - Audit giá trị cũ và mới.
4. **Lịch sử Hoàn hàng COD** (BR-ORD-11): cách đếm số đơn `RETURNED_TO_SENDER` theo số điện thoại liên hệ trên chi tiết đơn back-office, kèm index nếu cần.
5. Cập nhật tiêu chí nghiệm thu của task [33](../todo/33-staff-order-operations.md) (US-602 AC3, US-610) và [34](../todo/34-returns-refunds.md) (lý do Đổi trả, hoàn tiền COD) cho khớp thiết kế mới.

Nếu một điểm cần đổi quyết định nghiệp vụ đã chốt, dừng lại hỏi người dùng.

### Tiêu chí nghiệm thu

- [ ] Mỗi BR trong mục Nguồn được trỏ tới từ ít nhất một chỗ trong `docs/canonical/architecture/`.
- [ ] `11-database.md` có đủ cột, enum, ràng buộc cho mục 1–4; không có cột số tài khoản ngân hàng.
- [ ] Task 33 và 34 có tiêu chí nghiệm thu khớp thiết kế mới.
- [ ] `prettier --check` và kiểm tra link Markdown đạt.

## Kết quả

### Report: 52 thiết kế theo quy tắc sau giao hàng (`report.md`)

Chỉ sửa tài liệu; không code, không migration.

#### Quyết định thiết kế

| Mục                               | Quyết định                                                                                                                                                                                                                                                 | Lý do                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `returns.reason`                  | enum `defective`/`wrong_item`/`changed_mind`, NN; sửa khi `recorded`/`received`; mỗi lần sửa ghi `audit_logs` `return.reason-update`                                                                                                                       | BR-RET-10, US-606 AC2                                                                                                                                         |
| `returns.return_shipping_paid_by` | **Bỏ**                                                                                                                                                                                                                                                     | Suy ra hoàn toàn từ `reason` (BR-RET-06); phí xử lý ngoài hệ thống, không cộng vào Hoàn tiền. Lưu cả hai là hai nguồn sự thật có thể lệch khi Staff sửa lý do |
| `returns.requested_at`            | default `now()`, server đặt, không nhận từ request                                                                                                                                                                                                         | BR-RET-01: thời điểm Staff ghi nhận, không ghi lùi                                                                                                            |
| Dòng giảm > 50%                   | `(list_price − unit_price) × 2 > list_price` (số nguyên); chặn chỉ khi `changed_mind`, kiểm khi tạo và khi sửa lý do sang `changed_mind` (409)                                                                                                             | BR-RET-03, BR-PRC-04                                                                                                                                          |
| Hoàn tiền COD                     | `refunds.bank_transfer_ref`, `receiving_account_last4` (CHECK 4 chữ số), CHECK bắt buộc khi `refunded` có `cod_collection_id`; không có cột số tài khoản đầy đủ; UK `(cod_collection_id, reason, return_id)`                                               | BR-REF-04, ADR 0018                                                                                                                                           |
| Sửa thông tin giao hàng           | `PATCH /admin/orders/:id/contact` (`UpdateOrderContactService`): khoá Order, `PLACED`/`CONFIRMED`/`PACKING` và `fulfillment.hasShipmentInProgress = false` (hàm mới của `fulfillment`); audit `order.contact-update`; đổi SĐT thì thu hồi phiên tra cứu cũ | BR-ORD-10, US-610                                                                                                                                             |
| Voucher khi đổi SĐT               | Không đổi gì: `voucher_usages.phone` là số lúc đặt và là cột code hiện tại dùng để đếm (`prisma-voucher.repository.ts`)                                                                                                                                    | BR-VCH-07                                                                                                                                                     |
| Lịch sử Hoàn hàng COD             | `previousReturnedToSenderCount` trên chi tiết đơn back-office; partial IX `(contact_phone) WHERE status = 'RETURNED_TO_SENDER'`                                                                                                                            | BR-ORD-11, US-602 AC3                                                                                                                                         |

Không điểm nào đổi quyết định nghiệp vụ đã chốt.

#### File đã sửa

- `docs/canonical/architecture/11-database.md`: `orders` (BR-ORD-10/11, index), `voucher_usages.phone`, `refunds` (cột và CHECK COD), `returns` (`reason`, bỏ `return_shipping_paid_by`, `requested_at`, điều kiện dòng).
- `docs/canonical/architecture/modules/refunds-returns.md`: API `record` cho COD, `POST /admin/orders/:id/returns` có `reason`, `PATCH /admin/returns/:id/reason`, bảng lý do, luồng Hoàn tiền COD; bỏ câu hỏi mở về tài khoản ngân hàng (đã có ADR 0018).
- `docs/canonical/architecture/modules/ordering.md`: API chi tiết và sửa thông tin giao hàng, mục 5.4 và 5.5.
- `docs/canonical/architecture/modules/fulfillment.md`: `hasShipmentInProgress(orderId)`.
- Task 33 và 34: tiêu chí nghiệm thu mới cho US-602 AC3, US-610, lý do Đổi trả, Hoàn tiền COD.

#### Bao phủ BR

Mỗi BR của mục Nguồn được trỏ tới từ `docs/canonical/architecture/`: BR-ORD-10 (3 file), BR-ORD-11 (2), BR-REF-04 (3), BR-RET-01 (2), BR-RET-03 (2), BR-RET-05 (1), BR-RET-06 (2), BR-RET-10 (2), BR-VCH-07 (4).
