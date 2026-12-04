# Report: 52 thiết kế theo quy tắc sau giao hàng

Chỉ sửa tài liệu; không code, không migration.

## Quyết định thiết kế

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

## File đã sửa

- `docs/canonical/architecture/11-database.md`: `orders` (BR-ORD-10/11, index), `voucher_usages.phone`, `refunds` (cột và CHECK COD), `returns` (`reason`, bỏ `return_shipping_paid_by`, `requested_at`, điều kiện dòng).
- `docs/canonical/architecture/modules/refunds-returns.md`: API `record` cho COD, `POST /admin/orders/:id/returns` có `reason`, `PATCH /admin/returns/:id/reason`, bảng lý do, luồng Hoàn tiền COD; bỏ câu hỏi mở về tài khoản ngân hàng (đã có ADR 0018).
- `docs/canonical/architecture/modules/ordering.md`: API chi tiết và sửa thông tin giao hàng, mục 5.4 và 5.5.
- `docs/canonical/architecture/modules/fulfillment.md`: `hasShipmentInProgress(orderId)`.
- Task 33 và 34: tiêu chí nghiệm thu mới cho US-602 AC3, US-610, lý do Đổi trả, Hoàn tiền COD.

## Bao phủ BR

Mỗi BR của mục Nguồn được trỏ tới từ `docs/canonical/architecture/`: BR-ORD-10 (3 file), BR-ORD-11 (2), BR-REF-04 (3), BR-RET-01 (2), BR-RET-03 (2), BR-RET-05 (1), BR-RET-06 (2), BR-RET-10 (2), BR-VCH-07 (4).
