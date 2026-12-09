# Handbook kiểm thử thương mại điện tử

**Tài liệu bổ trợ**: chỉ tham khảo, không phải luật. Gộp ngày 2026-12-09 từ ba bộ handbook cũ (`ecommerce-testing-handbook/`, `software-testing-handbook-unified/`, `testing-quality-extension/`, 42 file); bản cũ xem bằng git history.

Luật kiểm thử nằm ở chỗ khác, file này không lặp lại:

| Cần gì                                                                 | Ở đâu                                                                                                                                                 |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tầng test, quy ước, lệnh và CI của Backend                             | [canonical/testing/strategy.md](../../canonical/testing/strategy.md)                                                                                  |
| Luật → kịch bản → tầng                                                 | [canonical/testing/traceability.md](../../canonical/testing/traceability.md)                                                                          |
| Nguyên tắc chung, chống over-testing, rubric 15 tiêu chí, prompt audit | [`docs/canonical/testing/`](https://github.com/LuongCongThanh/fashion-store/tree/main/docs/canonical/testing) của workspace (`README.md`, `audit.md`) |
| Gate, hành trình E2E full-stack, trách nhiệm FE/BE                     | Workspace: `quality-gates.md`, `critical-journeys.md`, `responsibility-matrix.md`                                                                     |
| Mỗi kịch bản dưới đây khớp luật nào, N/A hay cần BA                    | Workspace: `handbook-mapping.md` (tra theo mã kịch bản)                                                                                               |

## Invariant xuyên module

- Tổng tiền do server tính từ snapshot hợp lệ; dùng decimal hoặc đơn vị nhỏ nhất, quy tắc làm tròn rõ ràng.
- Không bán vượt tồn; giữ hàng, nhả hàng và xuất hàng không làm lệch sổ tồn.
- Một ý định checkout không tạo nhiều đơn hay nhiều lần thu tiền; idempotency có phạm vi và gắn với payload.
- Chỉ xác nhận thanh toán từ bằng chứng tin cậy được (IPN có chữ ký), không từ callback trình duyệt.
- Người dùng chỉ thấy dữ liệu được phép; thao tác back-office có audit trail.
- Lỗi giữa DB và dịch vụ ngoài không làm mất dữ liệu; đối soát và bù trừ chạy lại được.

## Danh mục kịch bản

Danh mục khởi đầu, không phải số test bắt buộc. Kịch bản giả định khách vãng lai (CART-06 gộp giỏ khách khi đăng nhập, checkout không tài khoản) là **N/A**: mua hàng bắt buộc có Tài khoản khách hàng (ADR 0027).

| Nhóm (ưu tiên) | Kịch bản                                                                                                                                                                                                                                                                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACCOUNTS (P0)  | 01 đăng ký email trùng · 02 token xác minh hết hạn/dùng lại · 03 đăng nhập sai và rate limit · 04 reset mật khẩu không lộ tài khoản · 05 thu hồi phiên · 06 refresh rotation · 07 liên kết tài khoản OAuth · 08 MFA cho staff · 09 RBAC từng action · 10 truy cập đơn người khác · 11 đổi email · 12 logout và cache riêng tư                                              |
| CATALOG (P1)   | 01 slug unique theo locale · 02 vòng lặp và độ sâu danh mục · 03 ẩn cha kéo theo nhánh con · 04 một danh mục chính · 05 SKU unique · 06 biến thể màu/size hợp lệ · 07 từ chối giá âm · 08 ảnh lỗi và alt · 09 sản phẩm nháp không public · 10 xoá mềm không phá lịch sử đơn · 11 SEO canonical/redirect · 12 sửa đồng thời không ghi đè                                    |
| CART (P1)      | 01 giỏ rỗng · 02 số lượng 0/âm/quá giới hạn · 03 SKU hết hàng · 04 giá thay đổi · 05 sản phẩm bị ẩn · 06 gộp giỏ khách khi đăng nhập (N/A) · 07 từ chối giỏ người khác · 08 cập nhật đồng thời · 09 invalidation cache · 10 refresh giữ giỏ · 11 double click · 12 response cũ không ghi đè                                                                                |
| PRICING (P0)   | 01 giá server khác client · 02 làm tròn tiền · 03 min spend dưới/bằng/trên ngưỡng · 04 voucher hết hạn đúng biên · 05 timezone · 06 quota đồng thời · 07 giới hạn mỗi user · 08 cộng dồn · 09 loại trừ SKU/danh mục · 10 ngưỡng miễn ship · 11 trần giảm giá · 12 hoàn tiền phân bổ giảm giá · 13 đổi giá sau checkout                                                     |
| INVENTORY (P0) | 01 hai người mua SKU cuối · 02 giữ hàng hết hạn · 03 nhả hàng lặp · 04 xuất hàng lặp · 05 điều chỉnh kho đồng thời · 06 rollback khi tạo đơn lỗi · 07 tồn không âm · 08 sổ tồn khớp · 09 cache cũ · 10 trả hàng chỉ nhập lại theo chính sách · 11 worker khởi động lại · 12 retry khi deadlock                                                                             |
| CHECKOUT (P0)  | 01 giỏ rỗng · 02 thiếu địa chỉ · 03 phí ship đổi · 04 voucher hết hạn · 05 server tính lại tổng · 06 double submit · 07 cùng idempotency key khác payload · 08 rollback giữa các bước DB · 09 timeout sau commit · 10 snapshot giá/SKU/địa chỉ · 11 chuyển trạng thái sai · 12 huỷ đơn đúng chính sách · 13 COD · 14 đơn người khác · 15 outbox không mất                  |
| PAYMENT (P0)   | 01 chữ ký webhook sai · 02 lệch số tiền/tiền tệ/đơn · 03 callback trình duyệt giả · 04 webhook trùng · 05 event sai thứ tự · 06 provider timeout · 07 retry không thu hai lần · 08 thanh toán thành công sau khi hết hạn · 09 thất bại không đánh dấu đã trả · 10 hoàn một phần · 11 hoàn vượt số đã thu · 12 hoàn trùng · 13 đối soát lệch · 14 log không chứa secret/thẻ |
| SHIPPING (P1)  | 01 địa chỉ không phục vụ · 02 phí theo trọng lượng · 03 báo giá hết hạn · 04 provider timeout · 05 tạo vận đơn trùng · 06 webhook tracking sai chữ ký · 07 trạng thái sai thứ tự · 08 giao thất bại · 09 đối soát COD · 10 huỷ vận đơn · 11 retry · 12 phí thực tế lệch báo giá                                                                                            |
| RETURNS (P0)   | 01 quá thời hạn · 02 trả vượt số mua · 03 trả một phần · 04 món không đủ điều kiện · 05 yêu cầu trùng · 06 hoàn theo snapshot và phân bổ giảm giá · 07 nhập lại đúng tình trạng · 08 quyền duyệt · 09 audit · 10 lỗi hoàn tiền sau khi nhận hàng · 11 trạng thái đổi trả và hoàn tiền độc lập                                                                              |
| CMS (P1)       | 01 ma trận vai trò từng action · 02 staff không tự sửa quyền · 03 bulk action lỗi một phần · 04 import CSV lỗi dòng · 05 export không lộ PII · 06 publish/unpublish · 07 sửa đồng thời · 08 audit người làm/trước/sau · 09 tìm/lọc/phân trang · 10 xác nhận thao tác phá huỷ · 11 kiểm file upload · 12 phiên hết hạn                                                      |
| SEARCH (P1)    | 01 tìm tiếng Việt có dấu · 02 kết hợp bộ lọc · 03 sort ổn định · 04 phân trang không trùng · 05 index cập nhật sau publish · 06 chỉ người đủ điều kiện được review · 07 kiểm duyệt · 08 XSS nội dung · 09 email gửi trùng · 10 retry hàng đợi · 11 huỷ đăng ký marketing · 12 template theo locale · 13 email không lộ dữ liệu                                             |

## Ví dụ thiết kế test

**Bảng quyết định Voucher** (không cộng dồn): áp dụng khi và chỉ khi đang hiệu lực, đủ min spend và còn lượt; thiếu một điều kiện thì từ chối. Biên min spend 500000 → thử 499999, 500000, 500001. Thời điểm: trước, đúng và sau lúc hết hạn theo quy ước mốc cuối loại trừ. Property: tổng giảm giá không vượt subtotal đủ điều kiện; tổng phân bổ bằng giảm giá sau làm tròn.

**Tranh SKU cuối** (DB thật, isolation như production, barrier có timeout; không giả bằng hai lệnh tuần tự):

```text
seed SKU with available = 1
submit checkout A and B concurrently behind a barrier, different keys
assert exactly one succeeds; available == 0; reserved == 1
assert no negative stock and no orphan order
```

**Webhook idempotency** (provider có thể gửi trùng; outbox giao ít nhất một lần nên consumer phải idempotent):

```text
seed pending order with expected amount and currency
send the same valid signed success event twice
assert payment succeeded once, one fulfillment event, ledger == expected amount
send an invalid signature for another pending order
assert no payment or order state change
```

**Mutation**: đổi `available >= quantity` thành `available > quantity`; test có `quantity == available` phải fail.

**Tiêm lỗi**:

| Lỗi                                  | Bất biến phải giữ                            |
| ------------------------------------ | -------------------------------------------- |
| DB lỗi giữa tạo đơn và giữ hàng      | Không commit một nửa                         |
| Provider timeout sau khi đã thu tiền | Không thu lại mù quáng; truy vấn và đối soát |
| Worker chết sau publish, trước ack   | Retry không tạo side effect trùng            |
| Cache không có                       | Fallback hoặc fail an toàn theo chính sách   |
| Webhook đến muộn                     | Đối soát, không bỏ qua tiền đã thu           |

## Phi chức năng và giám sát

- Security: BOLA/IDOR, RBAC, XSS, injection, CSRF khi dùng cookie, SSRF, upload, mass assignment, rate limit. Thanh toán: chữ ký, replay, xoay secret, không log dữ liệu thẻ.
- Performance: không đặt ngưỡng tuỳ tiện; xác định peak, workload, SLO, RPO/RTO với team; load test trên môi trường được phép, không tạo tải lên provider thật.
- Migration: chạy thử trên dữ liệu đại diện, tương thích khi deploy cuốn chiếu, thử restore backup.
- Giám sát có owner và runbook: lệch đơn/thanh toán, tồn âm, giữ hàng kẹt, webhook trễ, DLQ, tỉ lệ lỗi checkout, lệch hoàn tiền. Smoke production không tạo giao dịch thật.
