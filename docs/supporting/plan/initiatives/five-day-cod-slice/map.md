# Map quyết định: Lát cắt COD trong 5 ngày

## Destination

Sau 5 ngày làm việc, `be-demo` chạy được một lát cắt mua hàng COD từ đầu đến cuối qua API, chỉ merge vào `dev`:

- Khách hàng đăng ký, kích hoạt, đăng nhập, thêm vào Giỏ hàng, Tính thử, đặt đơn COD, xem lịch sử và chi tiết đơn, huỷ đơn trước Đang đóng gói.
- Quản lý shop xem danh sách và chi tiết đơn, xác nhận, chuyển sang Đang đóng gói, hoặc huỷ đơn có lý do.
- Trừ kho cho đơn ghi movement; huỷ đơn trả Hàng chờ xuất về Tồn kho và trả lượt Voucher.

Demo dừng ở **Đang đóng gói**. Bàn giao, giao hàng và các bước sau thuộc Ticket 33, vốn chờ GHN (32) và luật sau giao hàng (52).

## Notes

- Chốt ngày 2026-12-09 với chủ dự án qua phiên `grill-with-docs`. Ngày 1 là ngày PR tài liệu này được tạo.
- Chỉ repo `be-demo`. CMS và Storefront theo sau bằng hợp đồng OpenAPI.
- Nguồn lực: chủ dự án cùng agent, khoảng 8 giờ mỗi ngày, hai track chạy song song.
- `blocked-by` trong từng Ticket vẫn là nguồn chuẩn. Map này chỉ xếp lịch và đặt luật chống conflict.

## Decisions so far

| #   | Câu hỏi                         | Đã chốt                                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | "Hoàn thành" trong 5 ngày là gì | Lát cắt COD ở phần Destination, không phải toàn bộ [Ticket 25](../../tasks/todo/25-mvp-commerce-end-to-end.md). Bug nhỏ chỉ làm khi nằm trên đường đi của lát cắt                                                                                                                                                                        |
| 02  | Phạm vi repo                    | Chỉ `be-demo`                                                                                                                                                                                                                                                                                                                            |
| 03  | Nguồn lực                       | Chủ dự án cùng agent, khoảng 8 giờ/ngày, tối đa hai track song song khi không chạm cùng module                                                                                                                                                                                                                                           |
| 04  | Mua hàng vãng lai               | [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) thắng Ticket 25. Làm [105](../../tasks/todo/105-remove-guest-checkout.md) ngày 1; Ticket 25 bỏ các user story vãng lai                                                                                                                                    |
| 05  | Ticket đang làm dở              | Tạm dừng [29](../../tasks/todo/29-online-payment/spec.md) và giữ nhánh. [102](../../tasks/todo/102-machine-enforced-agent-rules.md) chỉ làm tiếp nếu xong trong nửa ngày đầu                                                                                                                                                             |
| 06  | Quy trình                       | Giữ quy trình hiện có: một ticket một nhánh một PR, `/code-review`, rebase, squash. Bug nhỏ cùng module gộp vào một PR và ghi đủ số ticket                                                                                                                                                                                               |
| 07  | Cách chạy song song             | Mỗi nhóm module là một **track**, gồm các ticket nối tiếp. Các track chạy song song. Ticket và PR giữ nguyên, không gộp ticket lớn                                                                                                                                                                                                       |
| 08  | Nội dung track                  | Track A (`auth`): 95 → 94 → 99 → 96 → 103, đúng thứ tự merge cố định của loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện). Track B (`cart`/`ordering`): 105 → (70 + 72) → (87 + 91 + 92) → 30 → 31 → 53. Sau khi Track A xong (2026-12-10), Track A nhận 51 (`inventory`). Hai track gặp nhau ở chỗ 31 và 53 cần 51, 53 cần 94 |
| 09  | Luật chống conflict             | Xem mục bên dưới                                                                                                                                                                                                                                                                                                                         |
| 10  | Thu hẹp và tách ticket          | 30 bỏ phụ thuộc 103/98, chỉ còn Khách hàng xem đơn. 31 giữ phần huỷ COD; phần huỷ online tách sang [106](../../tasks/todo/106-buyer-cancellation-online.md), chờ 29. 69, 71, 90 chuyển `wontfix` theo ADR 0027                                                                                                                           |
| 11  | Điểm dừng của demo              | Đang đóng gói. Không thêm chuyển trạng thái giao hàng bằng tay                                                                                                                                                                                                                                                                           |
| 12  | Phát hành                       | Chỉ merge vào `dev`. Không merge `dev` → `main`, không gắn tag: loạt Auth phải phát hành cùng CMS/Storefront, và 104 chưa làm                                                                                                                                                                                                            |
| 13  | Ghi quyết định                  | Map này, cùng các sửa đổi Ticket 25, 30, 31, 105, Ticket 106 mới, ba Ticket `wontfix` và bảng README, trong một PR `docs/*`                                                                                                                                                                                                              |

## Lịch

| Ngày | Chung                                                     | Track A (`auth`)       | Track B (`cart`/`ordering`/`inventory`)                                                                                                                                                                                                    |
| ---- | --------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | PR tài liệu này. 102 nếu còn ít việc                      | 95 (merge), bắt đầu 94 | [105](../../tasks/todo/105-remove-guest-checkout.md), merge trước 94                                                                                                                                                                       |
| 2    |                                                           | Merge 94, rồi 99       | PR [70](../../tasks/todo/70-cart-rejects-inactive-product.md) + [72](../../tasks/todo/72-cart-item-id-uuid.md), rồi [51](../../tasks/todo/51-order-stock-movements.md)                                                                     |
| 3    |                                                           | 96                     | PR [87](../../tasks/todo/87-checkout-locks-and-closes-cart.md) + [91](../../tasks/todo/91-retry-order-number-conflict.md) + [92](../../tasks/todo/92-checkout-drop-payment-import.md), rồi [30](../../tasks/todo/30-buyer-order-access.md) |
| 4    |                                                           | 103                    | [31](../../tasks/todo/31-buyer-cancellation.md), bắt đầu [53](../../tasks/todo/53-staff-cod-order-operations.md)                                                                                                                           |
| 5    | E2E cả lát cắt; cập nhật kết quả vào Ticket 25 và map này | Merge 103 (ngày đệm)   | Merge 53                                                                                                                                                                                                                                   |

Ticket của Track A: [95](../../tasks/done/95-drop-login-lockout.md), [94](../../tasks/done/94-two-fixed-roles.md), [99](../../tasks/done/99-client-surface-header.md), [96](../../tasks/done/96-shared-email-tokens-and-set-password.md), [103](../../tasks/done/103-signup-activation-and-consent.md).

## Tiến độ 2026-12-10

- **Track A xong sớm 3 ngày:** 95, 94, 99, 96, 103 đã merge vào `dev` trong ngày 1–2 (số PR ở [bảng Đã hoàn tất](../../README.md#đã-hoàn-tất-tasksdone)). Hiện trạng module: [báo cáo Auth 2026-12-10](../../../reports/module/2026-12-10-auth-module-report.md).
- **Track B chưa bắt đầu:** 105 vẫn `todo`.
- **Lập lại lịch (chốt 2026-12-10 qua phiên `grill-with-docs`):** Track A nhận [51](../../tasks/todo/51-order-stock-movements.md) (`inventory`, chỉ chờ 46 đã xong), làm ngay song song với 105. Track B còn 105 → (70 + 72) → (87 + 91 + 92) → 30 → 31 → 53. 31 và 53 vẫn chờ 51 merge. Bảng Lịch ở trên là lịch ban đầu.
- Đính chính báo cáo Auth (báo cáo không sửa sau khi viết): tổng 111 unit test đúng, nhưng bảng theo spec đếm thiếu. Số đúng: `session.service` 24, `set-password.service` 22, `registration.service` 14, `email-token.model` 9, `password-reset.service` 7, `auth.service` 6, `jwt.strategy` 5, `email-throttler.guard` 5, `email-link.service` 5, `token.service` 4, `google-login.service` 4, `password.service` 3, `current-account.service` 3. Rủi ro #1 của báo cáo do Ticket [107](../../tasks/todo/107-shared-rate-limit-store.md) nhận, #5 do Ticket [100](../../tasks/todo/100-me-for-every-account.md) nhận; #6 theo `testing/strategy.md` §Tên test (không đổi tên hàng loạt, Ticket sửa test nào thì gắn mã luật cho test đó).
- 29 và 102 vẫn tạm dừng theo quyết định 05, giữ `in-progress` và nhánh.

## Luật chống conflict

1. `docs/openapi/openapi.json` không sửa tay. Khi conflict thì rebase rồi chạy `npm run openapi:write`.
2. Migration Prisma chỉ tạo sau lần rebase cuối trước khi mở PR, để timestamp luôn mới nhất. Không sửa migration đã merge.
3. Bảng ở `plan/README.md` và tài liệu kiến trúc dùng chung (`modules/auth.md`, `modules/compliance.md`, `05-auth-security.md`, `11-database.md`): PR merge sau rebase và giải conflict. Thứ tự merge tài liệu dùng chung lúc đầu là 105 trước 94, 94 trước 103; 94 và 103 đã merge trước 105, nên 105 rebase lên `dev` hiện tại và giải conflict.
4. Track B không sửa code trong `src/security/` hay `src/modules/auth/`. Nếu cần, phần đó chuyển sang Track A.
5. Track A (51) chỉ sửa `src/modules/inventory/` và `modules/inventory.md`. Nếu 51 phải chạm `src/modules/checkout/`, merge sau PR 87 + 91 + 92 của Track B.

## Rủi ro

- **51 cần thêm cột hoặc migration** để ghi mã đơn: dừng và hỏi chủ dự án, như Ticket 51 yêu cầu.
- **105:** quyết định `user_id NOT NULL` khi làm, sau khi kiểm kê dữ liệu; ghi vào `## Kết quả` của Ticket 105.

## Out of scope

29, 32–36, 97, 98, 100, 101, 104, 106, 107; catalog (55, 76, 79–84); 57, 65, 73, 74, 86, 88, 89. Giao diện CMS và Storefront. Phát hành lên `main`.
