# Map quyết định và trạng thái: Lát cắt COD

## Destination

Mục tiêu là để `be-demo` chạy được một lát cắt mua hàng COD từ đầu đến cuối qua API, chỉ merge vào `dev`:

- Khách hàng đăng ký, kích hoạt, đăng nhập, thêm vào Giỏ hàng, Tính thử, đặt đơn COD, xem lịch sử và chi tiết đơn, huỷ đơn trước Đang đóng gói.
- Quản lý shop xem danh sách và chi tiết đơn, xác nhận, chuyển sang Đang đóng gói, hoặc huỷ đơn có lý do.
- Trừ kho cho đơn ghi movement; huỷ đơn trả Hàng chờ xuất về Tồn kho và trả lượt Voucher.

Demo dừng ở **Đang đóng gói**. Bàn giao, giao hàng và các bước sau thuộc Ticket 33, vốn chờ GHN (32) và luật sau giao hàng (52).

## Notes

- Phạm vi và quyết định được chốt với chủ dự án qua phiên `grill-with-docs`; trạng thái bên dưới lấy từ task tracker trong repository, không suy đoán tiến độ từ lịch cũ.
- Chỉ repo `be-demo`. CMS và Storefront theo sau bằng hợp đồng OpenAPI.
- `blocked-by` trong từng Ticket vẫn là nguồn chuẩn. Map này chỉ xếp lịch và đặt luật chống conflict.

## Decisions so far

| #   | Câu hỏi                               | Đã chốt                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01  | "Hoàn thành" của lát cắt là gì        | Lát cắt COD ở phần Destination, không phải toàn bộ [Ticket 25](../../tasks/todo/25-mvp-commerce-end-to-end.md). Bug nhỏ chỉ làm khi nằm trên đường đi của lát cắt                                                                                                                                                                                                                                                                                                              |
| 02  | Phạm vi repo                          | Chỉ `be-demo`                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 03  | Tiến độ                               | Không đặt lại lịch hoặc ước lượng. Trạng thái Track A, Track B và Ticket 105 lấy từ task tracker trong repository                                                                                                                                                                                                                                                                                                                                                              |
| 04  | Mua hàng cần Tài khoản                | [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) yêu cầu tài khoản cho Đơn hàng mới. [Ticket 105](../../tasks/todo/105-remove-guest-checkout.md) đang `todo`; Đơn hàng lịch sử chưa gắn được giữ nguyên và không tự gán chủ.                                                                                                                                                                                                                     |
| 05  | Ticket đang làm dở                    | Tạm dừng [29](../../tasks/todo/29-online-payment/spec.md). [102](../../tasks/done/102-machine-enforced-agent-rules.md) chỉ làm tiếp nếu xong trong nửa ngày đầu                                                                                                                                                                                                                                                                                                                |
| 06  | Quy trình                             | Giữ quy trình hiện có: một ticket một nhánh một PR, `/code-review`, rebase, squash. Bug nhỏ cùng module gộp vào một PR và ghi đủ số ticket                                                                                                                                                                                                                                                                                                                                     |
| 07  | Cách chạy song song                   | Mỗi nhóm module là một **track**, gồm các ticket nối tiếp. Các track chạy song song. Ticket và PR giữ nguyên, không gộp ticket lớn                                                                                                                                                                                                                                                                                                                                             |
| 08  | Nội dung track                        | Track A (`auth`): 95 → 94 → 99 → 96 → 103 (đã hoàn tất). Track B (`cart`/`ordering`): 105 (gộp 70, 72) → 55 (gộp 87, 91, 92) → 30 (gộp 31) → 53. Track C (`inventory`): 51, chạy song song với 105 vì 30 và 53 phụ thuộc 51. 124 (script kiểm traceability) làm trước 105. Thứ tự chung ở mục 14                                                                                                                                                                               |
| 09  | Luật chống conflict                   | Xem mục bên dưới                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 10  | Thu hẹp và tách ticket                | 30 bỏ phụ thuộc 103/98, chỉ còn Khách hàng xem đơn. 31 giữ phần huỷ COD; phần huỷ online tách sang [106](../../tasks/todo/106-buyer-cancellation-online.md), chờ 29. 69, 71, 90 chuyển `wontfix` theo ADR 0027                                                                                                                                                                                                                                                                 |
| 11  | Điểm dừng của demo                    | Đang đóng gói. Không thêm chuyển trạng thái giao hàng bằng tay                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 12  | Phát hành                             | Chỉ merge vào `dev`. Không merge `dev` → `main`, không gắn tag: loạt Auth phải phát hành cùng CMS/Storefront, và migration của 104 chưa chạy trên dữ liệu thật                                                                                                                                                                                                                                                                                                                 |
| 13  | Ghi quyết định                        | Map này, cùng các sửa đổi Ticket 25, 30, 31, 105, Ticket 106 mới, ba Ticket `wontfix` và bảng README, trong một PR `docs/*`                                                                                                                                                                                                                                                                                                                                                    |
| 14  | Thứ tự ưu tiên (chốt 2026-12-21)      | 124 → 105 (song song với 51) → 55 → 30 → 53. Chỉ có một luồng làm việc thì: 124 → 105 → 51 → 55 → 30 → 53, vì 51 chặn 30 và 53 còn 55 không chặn ticket nào. Sau lát cắt: 89 → 116 → 112 → 86 → 73 → 88. Chỉ 73 (nay chỉ còn phần `addressId` ở `identity`) làm xen giữa được khi đang chờ review. 86 sửa khoảng 52 chỗ ở mọi module, kể cả `checkout`, nên chỉ làm sau khi 55 merge (sửa 2026-12-21, quyết định 15). 104 không nằm trong hàng đợi code, chỉ chờ đợt phát hành |
| 15  | Ticket chạy độc lập (chốt 2026-12-21) | Một ticket **chạy độc lập** khi (a) mọi `blocked-by` đã `done` **và** (b) nó không sửa chung file nguồn, enum hoặc model Prisma với một ticket đang mở song song. Thiếu (b) thì thêm `blocked-by` theo chỗ trùng file: 88 chờ 51 và 55, 89 chờ 51, 112 chờ 105 (cùng enum `ConsentChannel`). Phần `inventory.controller.ts` của 73 gộp vào 51. Định nghĩa này chỉ dùng trong kế hoạch, không phải luật chung. Hiện chỉ cặp 105 ∥ 51 chạy song song, cùng 73 làm xen giữa       |

## Trạng thái theo tracker

- **Track A (`auth`) hoàn tất:** 95, 94, 99, 96, 103 đều ở `tasks/done/`.
- **Track B (`cart`/`ordering`) chưa bắt đầu:** Ticket [105](../../tasks/todo/105-remove-guest-checkout.md) vẫn `todo`; các lát cắt sau chờ theo `blocked-by` trong từng task.
- **Ticket 51 (`inventory`) vẫn `todo`** theo [plan README](../../README.md); đây là phụ thuộc của Ticket 30 (đã gộp 31) và 53, không phải phần đã hoàn tất của Track A.
- **Ticket 104 chờ đợt phát hành:** xem [Ticket 104](../../tasks/todo/104-legacy-auth-data-conversion.md#kết-quả).
- Không giữ lịch 5 ngày cũ như cam kết tiến độ; dùng trạng thái task và phụ thuộc trong repository làm nguồn chuẩn.

## Luật chống conflict

1. `docs/openapi/openapi.json` không sửa tay. Khi conflict thì rebase rồi chạy `npm run openapi:write`.
2. Migration Prisma chỉ tạo sau lần rebase cuối trước khi mở PR, để timestamp luôn mới nhất. Không sửa migration đã merge.
3. Bảng ở `plan/README.md` và tài liệu kiến trúc dùng chung (`modules/auth.md`, `modules/administration.md`, `05-auth-security.md`, `11-database.md`): PR merge sau rebase và giải conflict. Các Ticket Auth 94/103 đã hoàn tất; Ticket 105 vẫn chưa bắt đầu.
4. Track B không sửa code trong `src/security/` hay `src/modules/auth/`. Nếu cần, phần đó chuyển sang Track A.
5. Ticket 51 chỉ sửa `src/modules/inventory/` và `modules/inventory.md`, cộng hai Quyền tồn kho trong `src/security/contracts/role-permissions.ts` (kèm spec) và tag `Inventory` ở `src/common/swagger/api-tags.ts` (sửa 2026-12-21: Track A đã xong nên không ai sửa song song `role-permissions.ts`; `api-tags.ts` có thể trùng với 105, giải bằng rebase). Nếu cần chạm `src/modules/checkout/`, phối hợp với Ticket 55 (gộp 87, 91, 92); không xem Ticket 51 là một Track đã hoàn tất.

## Rủi ro

- **51 cần thêm cột hoặc migration** để ghi mã đơn: dừng và hỏi chủ dự án, như Ticket 51 yêu cầu.
- **105:** không được gán Tài khoản cho Đơn hàng lịch sử; kiểm kê dữ liệu trước migration. `orders.user_id` tiếp tục nullable để giữ đơn lịch sử, trong khi luồng tạo đơn mới bắt buộc có Tài khoản; ghi kết quả kiểm kê/migration vào Ticket 105.

## Out of scope

29, 32–36, 97, 98, 100, 101, 104, 106, 107; catalog (76, 79–84); 57, 65, 74. Sau lát cắt, theo thứ tự ở mục 14: 89, 116, 112, 86, 73, 88. Giao diện CMS và Storefront. Phát hành lên `main`.
