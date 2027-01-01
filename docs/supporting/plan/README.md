# Kế hoạch và nhiệm vụ

> **Tài liệu bổ trợ**: chỉ tham khảo, không phải luật. Luật ở [tài liệu chính thống](../../README.md).

Nơi theo dõi công việc của dự án (thay cho GitHub Issues).

## Cấu trúc

```
docs/supporting/plan/
├── README.md                    ← file này: bảng tổng hợp nhiệm vụ
├── initiatives/<effort>/map.md  ← map quyết định; câu hỏi và câu trả lời nằm ngay trong map. Kết quả chốt đi vào canonical/ (ADR, luật) và sinh Ticket trong tasks/
└── tasks/
    ├── todo/                    ← chưa hoàn tất (status todo, ready-for-agent hoặc in-progress)
    ├── done/                    ← đã hợp nhất (status done)
    └── wontfix/                 ← đã quyết định không làm, lý do trong file Ticket
        └── <NN>-<kebab-name>.md ← một Ticket: frontmatter status/pr/blocked-by, ## Yêu cầu, ## Kế hoạch, ## Kết quả
```

| Thư mục                           | Số nhiệm vụ | Ý nghĩa                                                         |
| --------------------------------- | ----------- | --------------------------------------------------------------- |
| [tasks/todo/](./tasks/todo)       | 9           | Chưa hoàn tất: 7 `todo`, 2 `in-progress` (36, 104).             |
| [tasks/done/](./tasks/done)       | 102         | Đã hợp nhất.                                                    |
| [tasks/wontfix/](./tasks/wontfix) | 19          | Không làm hoặc đã gộp vào Ticket khác; lý do trong file Ticket. |

Quy ước:

- `NN` là thứ tự thực hiện, trừ khi đoạn **Thứ tự ưu tiên hiện tại** ở mục Chưa hoàn tất ghi khác. Tên file dùng tiếng Anh theo kiểu kebab-case.
- Mỗi Ticket là **một file** `tasks/<trạng thái>/NN-<slug>.md` (khuôn ở [docs-structure.md](../../agents/docs-structure.md)): `## Yêu cầu` (vấn đề, phạm vi, tiêu chí hoàn tất), `## Kế hoạch` (thêm khi bắt đầu làm), `## Kết quả` (thêm khi xong, gồm số đo trước và sau). Ticket cũ đã được ghép từ `spec.md`, `plan.md`, `guide.md`, `metric.md`, `report.md`; tên file gốc ghi trong tiêu đề mục con.
- Việc cần nhiều PR thì chia thành nhiều Ticket nối bằng `blocked-by`, không dùng thư mục `issues/`. Ngoại lệ còn lại: [Ticket 29](./tasks/todo/29-online-payment/spec.md) vẫn là thư mục có `issues/` cho tới khi được chia.
- Trường `status` trong frontmatter nhận một trong các giá trị `todo` | `ready-for-agent` | `in-progress` | `done`. `ready-for-agent` theo [nhãn triage](../../agents/triage-labels.md): task đã đủ đặc tả để agent bắt đầu; chỉ người dùng chuyển `todo` sang `ready-for-agent`. Cập nhật bảng cùng lúc.
- Chỉ viết đầy đủ nội dung nhiệm vụ khi bắt đầu (sau khi nhiệm vụ trước đã được hợp nhất); trước đó chỉ cần `## Yêu cầu`. Khi bắt đầu phải đối chiếu lại với mã hiện tại.
- Khi phát sinh việc mới: tạo `tasks/todo/NN-<slug>.md` và thêm một dòng vào bảng của module tương ứng trong mục **Chưa hoàn tất**.
- Thư mục nhóm theo tình trạng chỉ để điều hướng; `status` trong frontmatter vẫn là nguồn chuẩn. Task `todo` và `in-progress` đều nằm trong `tasks/todo/`.
- Khi task hợp nhất: đặt `status: done`, ghi `pr`, viết `## Kết quả`, rồi `git mv` file sang `tasks/done/`, chuyển dòng sang bảng **Đã hoàn tất** và sửa các link trỏ tới task đó. Task cha (như 25) chỉ chuyển khi mọi task con đã `done` và tiêu chí của nó đạt.
- Khi quyết định không làm: ghi quyết định và lý do trong file Ticket, rồi `git mv` sang `tasks/wontfix/`. Gộp Ticket cũng vậy: chuyển yêu cầu vào mục `### Phần gộp từ Ticket NN` của Ticket giữ lại, file cũ chỉ còn dòng quyết định trỏ tới Ticket đó. Chưa rõ hoặc đang bị chặn thì vẫn ở `tasks/todo/`.
- `blocked-by` ghi tên file Ticket không kèm `.md` (ví dụ `46-migrate-checkout`), không kèm `todo/`, `done/` hay `wontfix/`; khi tra phụ thuộc, tìm trong cả ba nhóm.
- Không lặp lại trạng thái trong phần thân Ticket (ví dụ dòng `**Status:**`); chỉ dùng frontmatter.
- Số token trong `## Kết quả` là số **đo thực tế** (không ước lượng), chia theo mã nguồn / kiểm thử / tài liệu / khảo sát: `npm run tokens -- <sessionId|latest> [--since <ISO>] [--until <ISO>] --md` (`scripts/token-usage.ts` đọc bản ghi phiên Claude Code tại `~/.claude/projects/`; chỉ phân loại được tệp sửa bằng Write/Edit — sửa bằng Bash được tính vào `explore/chat`).

## Danh sách nhiệm vụ

Thứ tự thực hiện ở mục dưới. Initiative đã đóng và tài liệu đã xoá: [chỉ mục archive](../archive/README.md). Báo cáo theo module và retro: [reports/](../reports/).

Hàng có sẵn và May đo: map quyết định [initiatives/product-offerings/](./initiatives/product-offerings/map.md).

Lát cắt COD trong 5 ngày (lịch, hai track song song, luật chống conflict): [initiatives/five-day-cod-slice/](./initiatives/five-day-cod-slice/map.md).

### Chưa hoàn tất (`tasks/todo/`)

**Thứ tự ưu tiên hiện tại** (chốt 2026-12-23, ghi đè thứ tự `NN` cho tới khi đổi lại; chi tiết ở [map COD mục 16–20](./initiatives/five-day-cod-slice/map.md)): chuỗi COD trước, 125 ∥ 126 → 32 → 128 → 33 → 34 (129, 130 sau 32) → (35 ∥ 114 ∥ 117). 29 rồi 106 tạm dừng tới sau 35. 104 chỉ chờ đợt phát hành. Lát cắt COD và hàng đợi sau nó (thứ tự chốt 2026-12-21: 124 → 105 ∥ 51 → 55 → 30 → 53 → 89 → 116 → 112 → 86 → 73 → 88) đã xong. Ticket nào chạy độc lập được: [map COD mục 15](./initiatives/five-day-cod-slice/map.md).

Nhóm theo module đích ở [01-system.md §7](../../canonical/architecture/01-system.md#7-quyền-sở-hữu-dữ-liệu); ticket chạm nhiều module xếp theo module sở hữu bảng chính mà nó ghi vào. Trong mỗi nhóm, `NN` vẫn là thứ tự thực hiện.

#### `auth`

| #   | Nhiệm vụ                                                                                                       | Trạng thái  | Phụ thuộc                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------- |
| 104 | [Chuyển dữ liệu Auth cũ, bảo toàn mật khẩu chưa rõ nguồn gốc](./tasks/todo/104-legacy-auth-data-conversion.md) | in-progress | 96-shared-email-tokens-and-set-password, 103-signup-activation-and-consent |

#### `cart`

| #   | Nhiệm vụ | Trạng thái | Phụ thuộc |
| --- | -------- | ---------- | --------- |

#### `inventory`

| #   | Nhiệm vụ | Trạng thái | Phụ thuộc |
| --- | -------- | ---------- | --------- |

#### `ordering`

| #   | Nhiệm vụ                                                                                                    | Trạng thái                 | Phụ thuộc                                                                                                                                                                             |
| --- | ----------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 33  | [Nghiệp vụ Staff xử lý đơn](./tasks/done/33-staff-order-operations.md)                                      | done                       | 27-inventory-availability, 41-migrate-inventory, 32-ghn-fulfillment, 94-two-fixed-roles, 52-after-delivery-rules-design, 53-staff-cod-order-operations, 128-ghn-status-reconciliation |
| 106 | [Huỷ đơn online (Khách hàng và Staff) và nghĩa vụ hoàn tiền](./tasks/todo/106-buyer-cancellation-online.md) | todo (tạm dừng tới sau 29) | 29-online-payment, 30-buyer-orders-view-and-cod-cancel                                                                                                                                |

#### `payment`

| #   | Nhiệm vụ                                                                | Trạng thái                                                                                                            | Phụ thuộc                                                    |
| --- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 29  | [Thanh toán online và đối soát](./tasks/todo/29-online-payment/spec.md) | todo (tạm dừng tới sau 35 theo [map COD](./initiatives/five-day-cod-slice/map.md) mục 16; phần 01 đã merge ở PR #156) | 28-cod-checkout, 46-migrate-checkout, 35-order-notifications |

#### `fulfillment`

| #   | Nhiệm vụ                                                                                       | Trạng thái | Phụ thuộc                                                                                    |
| --- | ---------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------- |
| 32  | [Bàn giao và tạo Vận đơn GHN](./tasks/done/32-ghn-fulfillment.md)                              | done       | 28-cod-checkout, 125-transactional-outbox, 126-cod-receivables, 127-administrative-units-api |
| 128 | [Webhook GHN, Đối soát và trạng thái giao hàng](./tasks/done/128-ghn-status-reconciliation.md) | done       | 32-ghn-fulfillment                                                                           |
| 129 | [Admin ánh xạ phường/xã sang GHN](./tasks/done/129-ghn-ward-mapping-admin.md)                  | done       | 32-ghn-fulfillment                                                                           |
| 130 | [Phí ship GHN thời gian thực](./tasks/done/130-ghn-live-shipping-fee.md)                       | done       | 32-ghn-fulfillment, 129-ghn-ward-mapping-admin                                               |

#### `returns-refunds`

| #   | Nhiệm vụ                                                              | Trạng thái | Phụ thuộc                                                                      |
| --- | --------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------ |
| 34  | [Hoàn hàng, Đổi trả và Hoàn tiền](./tasks/done/34-returns-refunds.md) | done       | 33-staff-order-operations, 52-after-delivery-rules-design, 126-cod-receivables |

#### `notification`

| #   | Nhiệm vụ                                                                    | Trạng thái | Phụ thuộc                                                                                                        |
| --- | --------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------- |
| 35  | [Thông báo Email theo vòng đời đơn](./tasks/todo/35-order-notifications.md) | todo       | 28-cod-checkout, 32-ghn-fulfillment, 128-ghn-status-reconciliation, 34-returns-refunds, 125-transactional-outbox |

#### `administration`

| #   | Nhiệm vụ                                                                                                                   | Trạng thái  | Phụ thuộc                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 36  | [Đồng ý dữ liệu, vận hành và báo cáo (nhiệm vụ cha)](./tasks/todo/36-compliance-operations-reporting.md)                   | in-progress | —                                                                                                                                |
| 114 | [Yêu cầu xoá dữ liệu cho Tài khoản và đơn lịch sử chưa gắn Tài khoản (gộp 115)](./tasks/todo/114-data-erasure-requests.md) | todo        | 98-google-login-links-pending-account, 28-cod-checkout, 33-staff-order-operations, 34-returns-refunds, 101-back-office-customers |
| 117 | [Báo cáo doanh thu và xuất dữ liệu kế toán](./tasks/todo/117-accounting-reports-exports.md)                                | todo        | 28-cod-checkout, 33-staff-order-operations, 34-returns-refunds, 126-cod-receivables                                              |

#### Xuyên module

| #   | Nhiệm vụ                                                                                                                | Trạng thái | Phụ thuộc       |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| 25  | [MVP thương mại end-to-end (nhiệm vụ cha)](./tasks/todo/25-mvp-commerce-end-to-end.md)                                  | todo       | xem frontmatter |
| 125 | [Transactional outbox dùng chung: bảng `outbox_events`, dispatcher và worker](./tasks/done/125-transactional-outbox.md) | done       | —               |

### Đã hoàn tất (`tasks/done/`)

| #   | Nhiệm vụ                                                                                                                                                                    | PR        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 01  | [Mô hình bốn vai trò](./tasks/done/01-rename-roles.md)                                                                                                                      | #60       |
| 02  | [Đăng nhập trả vai trò, quản lý nhân viên, lệnh tạo quản trị](./tasks/done/02-login-role-staff-cli.md)                                                                      | #60       |
| 03  | [Trạng thái sản phẩm và lưu trữ](./tasks/done/03-product-status-archive.md)                                                                                                 | #60       |
| 04  | [Kích cỡ, màu sắc và quy tắc biến thể](./tasks/done/04-sizes-colors-variants.md)                                                                                            | #60       |
| 05  | [Danh mục nhiều cấp](./tasks/done/05-nested-categories.md)                                                                                                                  | #60       |
| 06  | [Gộp chức năng danh mục và sản phẩm thành một mô-đun](./tasks/done/06-catalog-module.md)                                                                                    | #63       |
| 07  | [Gộp `auth` và `staff` vào mô-đun định danh](./tasks/done/07-identity-module.md)                                                                                            | #65       |
| 08  | [Tách `AuthService` theo từng nghiệp vụ](./tasks/done/08-identity-use-case-services.md)                                                                                     | #76       |
| 09  | [Cổng phân quyền `@Authorize` ở `common/auth/`](./tasks/done/09-authorize-decorator.md)                                                                                     | #67       |
| 10  | [Gom hạ tầng vào `infrastructure/`](./tasks/done/10-infrastructure-folder.md)                                                                                               | #68       |
| 12  | [`identity/` theo cấu trúc phẳng](./tasks/done/12-identity-subfolders.md)                                                                                                   | #77       |
| 13  | [`catalog/` theo cấu trúc phẳng](./tasks/done/13-catalog-subfolders.md)                                                                                                     | #75       |
| 14  | [Phát hành hợp đồng OpenAPI theo phiên bản](./tasks/done/14-openapi-contract.md)                                                                                            | #80       |
| 15  | [Lược đồ RBAC và chuyển đổi dữ liệu `ADMIN`/`STAFF`](./tasks/done/15-rbac-schema.md)                                                                                        | #81       |
| 16  | [`PermissionsGuard` và `auth/me`](./tasks/done/16-permissions-guard.md)                                                                                                     | #82       |
| 17  | [API quản lý vai trò và quyền](./tasks/done/17-access-admin-api.md)                                                                                                         | #83, #115 |
| 18  | [Chi tiết tài khoản nội bộ kèm vai trò](./tasks/done/18-staff-detail-roles.md)                                                                                              | #85       |
| 19  | [Tìm kiếm, sắp xếp, lọc giá Sản phẩm](./tasks/done/19-catalog-search-sort.md)                                                                                               | #86       |
| 20  | [Tải ảnh sản phẩm lên Cloudinary](./tasks/done/20-product-image-upload.md)                                                                                                  | #87       |
| 21  | [Slug sản phẩm, giới tính và lọc danh mục con](./tasks/done/21-product-slug-gender.md)                                                                                      | #90       |
| 22  | [Giá khuyến mãi](./tasks/done/22-sale-prices.md)                                                                                                                            | #91       |
| 23  | [Quản lý voucher](./tasks/done/23-vouchers.md)                                                                                                                              | #92       |
| 24  | [Hoàn thiện hợp đồng danh mục cho CMS và cửa hàng](./tasks/done/24-category-content.md)                                                                                     | #98, #116 |
| 26  | [Giỏ hàng Buyer và gộp giỏ](./tasks/done/26-buyer-cart.md)                                                                                                                  | #118      |
| 27  | [Tồn kho và điều chỉnh Staff](./tasks/done/27-inventory-availability.md)                                                                                                    | #119      |
| 28  | [Tính thử và đặt đơn COD](./tasks/done/28-cod-checkout.md)                                                                                                                  | #120      |
| 30  | [Khách hàng xem đơn và huỷ đơn COD (gộp 31)](./tasks/done/30-buyer-orders-view-and-cod-cancel.md)                                                                           | #339      |
| 37  | [Định danh và hồ sơ Khách hàng](./tasks/done/37-customer-identity-profile.md)                                                                                               | #117      |
| 38  | [Viết tài liệu chuẩn kiến trúc module](./tasks/done/38-architecture-standard-docs.md)                                                                                       | #141      |
| 39  | [Nền móng dùng chung cho kiến trúc mới](./tasks/done/39-shared-architecture-foundations.md)                                                                                 | #142      |
| 40  | [Script sinh luật lint ranh giới](./tasks/done/40-lint-boundary-generator.md)                                                                                               | #143      |
| 41  | [Chuyển module inventory sang kiến trúc chung](./tasks/done/41-migrate-inventory.md)                                                                                        | #144      |
| 42  | [Chuyển module voucher sang kiến trúc chung](./tasks/done/42-migrate-voucher.md)                                                                                            | #146      |
| 43  | [Chuyển feature catalog/category sang kiến trúc chung](./tasks/done/43-migrate-catalog-category.md)                                                                         | #153      |
| 44  | [Chuyển catalog/product, product-option, pricing và tạo CatalogService](./tasks/done/44-migrate-catalog-product-option-pricing.md)                                          | #154      |
| 45  | [Chuyển module cart sang kiến trúc chung](./tasks/done/45-migrate-cart.md)                                                                                                  | #159      |
| 46  | [Chuyển module checkout sang kiến trúc chung](./tasks/done/46-migrate-checkout.md)                                                                                          | #155      |
| 47  | [Chuyển identity/access và internal-account sang kiến trúc chung](./tasks/done/47-migrate-identity-access-internal-account.md)                                              | #160      |
| 48  | [Chuyển identity/auth sang kiến trúc chung](./tasks/done/48-migrate-identity-auth.md)                                                                                       | #161      |
| 49  | [Hoàn tất chuyển đổi kiến trúc](./tasks/done/49-finalize-architecture-migration.md)                                                                                         | #162      |
| 50  | [Sửa race khi xác nhận phiếu kiểm kê](./tasks/done/50-fix-stock-count-confirm-race.md)                                                                                      | #145      |
| 51  | [Movement khi trừ kho cho đơn, danh sách Tồn kho và lịch sử biến động (gộp 65, phần inventory của 73)](./tasks/done/51-order-stock-movements-and-inventory-history.md)      | #336      |
| 52  | [Cập nhật thiết kế theo quy tắc sau giao hàng](./tasks/done/52-after-delivery-rules-design.md)                                                                              | #195      |
| 53  | [Staff xử lý đơn COD cơ bản](./tasks/done/53-staff-cod-order-operations.md)                                                                                                 | #340      |
| 55  | [Gia cố transaction đặt đơn: thứ tự khoá, khoá và đóng giỏ, sinh lại Mã đơn, bỏ import `PaymentModule` (gộp 87, 91, 92)](./tasks/done/55-checkout-transaction-hardening.md) | #338      |
| 57  | [Lint chặn truy cập `users` ngoài `auth`/`user-profile` và `utils/` import cửa HTTP hoặc `data/` (gộp 109)](./tasks/done/57-lint-module-boundary-rules.md)                  | #290      |
| 58  | [E2e chặn merge trong CI và báo cáo operation chưa có e2e](./tasks/done/58-e2e-ci-gate.md)                                                                                  | #190      |
| 59  | [E2e cho Giỏ hàng](./tasks/done/59-cart-e2e.md)                                                                                                                             | #196      |
| 60  | [E2e cho Giá khuyến mãi và Voucher ở Back-office](./tasks/done/60-sale-price-voucher-e2e.md)                                                                                | #197      |
| 61  | [E2e HTTP cho Tồn kho](./tasks/done/61-inventory-http-e2e.md)                                                                                                               | #198      |
| 62  | [E2e cho phần Định danh còn thiếu](./tasks/done/62-identity-e2e-gaps.md)                                                                                                    | #199      |
| 63  | [E2e đồng thời và quote lỗi thời cho đặt đơn COD](./tasks/done/63-checkout-concurrency-e2e.md)                                                                              | #200      |
| 64  | [E2e cho luồng ảnh Sản phẩm](./tasks/done/64-product-image-presign-e2e.md)                                                                                                  | #201      |
| 66  | [Khai header `X-Cart-Session` trong API Contract](./tasks/done/66-cart-session-header-contract.md)                                                                          | #191      |
| 67  | [`agents:check` chạy được trên checkout Windows không có symlink](./tasks/done/67-agents-check-windows.md)                                                                  | #194      |
| 68  | [Chặn PR nâng dependency làm đổi API Contract ngoài ý muốn](./tasks/done/68-contract-change-from-dependency.md)                                                             | #193      |
| 73  | [`addressId` không phải UUID trả 404 hoặc 400, không phải 500 (gộp 74; phần inventory chuyển sang 51)](./tasks/done/73-non-uuid-path-params.md)                             | #344      |
| 75  | [Fingerprint của Tính thử không chứa số tồn](./tasks/done/75-quote-fingerprint-without-stock.md)                                                                            | #204      |
| 76  | [Bỏ index cũ "một ảnh chính cho mỗi Sản phẩm" để mỗi màu có ảnh chính riêng](./tasks/done/76-drop-one-primary-per-product-index.md)                                         | #306      |
| 77  | [E2e happy path cho 4 operation còn thiếu](./tasks/done/77-e2e-remaining-operations.md)                                                                                     | #205      |
| 78  | [`npm test` đạt trên Windows](./tasks/done/78-windows-unit-tests.md)                                                                                                        | #210      |
| 79  | [Loại trang phục, Phom, luật Giới tính và Bảng số đo (gộp 82)](./tasks/done/79-garment-type-fit-gender-size-charts.md)                                                      | #317      |
| 80  | [Phương thức bán và điều kiện đăng bán (danh sách Storefront tách sang 122)](./tasks/done/80-product-offerings-publish-rule.md)                                             | #318      |
| 81  | [Vải, Kiểu ve, Kiểu cổ](./tasks/done/81-fabrics-and-style-options.md)                                                                                                       | #323      |
| 83  | [Bộ vest](./tasks/done/83-suits.md)                                                                                                                                         | #324      |
| 85  | [Chuẩn hoá ADR và sửa tài liệu chính thống lệch với code](./tasks/done/85-docs-normalization.md)                                                                            | #227      |
| 86  | [Đưa `Clock` port vào cho luật dựa trên thời gian](./tasks/done/86-clock-port.md)                                                                                           | #348      |
| 88  | [Giữ hàng bằng bản ghi `inventory_reservations`, bỏ bộ đếm `reserved_quantity`](./tasks/done/88-inventory-reservation-rows.md)                                              | #346      |
| 89  | [Audit back-office, Cấu hình vận hành và lịch sử thay đổi (gộp 113)](./tasks/done/89-back-office-audit-and-settings.md)                                                     | #341      |
| 93  | [Tài liệu cấu hình, hợp đồng lỗi và request pipeline theo code hiện tại](./tasks/done/93-as-built-api-config-docs.md)                                                       | #229      |
| 94  | [Thay RBAC tuỳ biến bằng hai Vai trò cố định](./tasks/done/94-two-fixed-roles.md)                                                                                           | #249      |
| 95  | [Bỏ khoá Tài khoản sau nhiều lần đăng nhập sai](./tasks/done/95-drop-login-lockout.md)                                                                                      | #248      |
| 96  | [Token email và cơ chế đặt mật khẩu dùng chung](./tasks/done/96-shared-email-tokens-and-set-password.md)                                                                    | #251      |
| 97  | [Mời Quản lý shop bằng Lời mời](./tasks/done/97-staff-invitations.md)                                                                                                       | #265      |
| 98  | [Google kích hoạt Khách hàng và bổ sung đồng ý còn thiếu](./tasks/done/98-google-login-links-pending-account.md)                                                            | #259      |
| 100 | [`/me` dùng chung, đổi mật khẩu và thu hồi phiên](./tasks/done/100-me-for-every-account.md)                                                                                 | #266      |
| 99  | [Từ chối sai loại Tài khoản lúc đăng nhập bằng `X-Client-Surface`](./tasks/done/99-client-surface-header.md)                                                                | #247      |
| 101 | [Xem và khoá Khách hàng ở back-office](./tasks/done/101-back-office-customers.md)                                                                                           | #285      |
| 102 | [Chuyển luật của repo sang kiểm tra bằng máy cho mọi agent](./tasks/done/102-machine-enforced-agent-rules.md)                                                               | #233      |
| 103 | [Đăng ký, kích hoạt và bằng chứng đồng ý](./tasks/done/103-signup-activation-and-consent.md)                                                                                | #252      |
| 105 | [Bỏ giỏ và checkout cho Khách vãng lai theo ADR 0027, sửa hai lỗi còn lại của giỏ (gộp 70, 72)](./tasks/done/105-remove-guest-checkout.md)                                  | #334      |
| 107 | [Rate limit dùng store Redis chung cho mọi instance](./tasks/done/107-shared-rate-limit-store.md)                                                                           | #283      |
| 108 | [Typecheck không dùng `.d.ts` cũ trong `dist/` khi file nguồn đã xoá](./tasks/done/108-typecheck-ignores-stale-dist.md)                                                     | #263      |
| 110 | [Bỏ `policyVersion` khỏi request; Backend ghi phiên bản đang hiệu lực](./tasks/done/110-drop-policy-version-from-requests.md)                                               | #267      |
| 111 | [Admin dev cố định trên mọi máy và lệnh `db:sync`](./tasks/done/111-fixed-dev-admin-seed.md)                                                                                | #269      |
| 112 | [Hoàn thiện lựa chọn email marketing](./tasks/done/112-marketing-consent-management.md)                                                                                     | #345      |
| 116 | [Ghi lịch sử truy cập dữ liệu cá nhân](./tasks/done/116-personal-data-access-logs.md)                                                                                       | #342      |
| 118 | [Chỉ gán Sản phẩm vào Danh mục lá](./tasks/done/118-category-tree-leaf-only.md)                                                                                             | #280      |
| 119 | [Chuyển mọi module sang bố cục thư mục của ADR 0024](./tasks/done/119-migrate-all-modules-to-plain-layout.md)                                                               | #281      |
| 120 | [Seed cây Danh mục mặc định](./tasks/done/120-default-category-tree-seed.md)                                                                                                | #307      |
| 121 | [Chuyển race test của Staff sang `test/system`](./tasks/done/121-staff-race-tests-to-system.md)                                                                             | #289      |
| 122 | [Danh sách, tìm kiếm và bộ lọc Storefront cho Phương thức bán (tách từ 80)](./tasks/done/122-storefront-offering-listing.md)                                                | #325      |
| 123 | [Dọn tầng và trùng lặp trong feature Product của Catalog](./tasks/done/123-catalog-product-layering-cleanup.md)                                                             | #327      |
| 124 | [Kiểm ô PASS của bảng traceability bằng script](./tasks/done/124-traceability-pass-check.md)                                                                                | #331      |
| 126 | [Ghi Khoản thu COD khi đặt đơn và huỷ khi huỷ đơn](./tasks/done/126-cod-receivables.md)                                                                                     | #351      |
| 127 | [Danh mục đơn vị hành chính 2 cấp: bảng `provinces`, `wards` và API public](./tasks/done/127-administrative-units-api.md)                                                   | #357      |

Ghi chú:

- Nhiệm vụ 17 hoàn tất qua hai PR: #83 hợp nhất phần API RBAC, #115 hợp nhất closure tài liệu và guard CLI ngăn tạo Admin thứ hai active.
- Nhiệm vụ 24 hoàn tất phần BE: ticket 01–03 về locale, backfill và biên tập bản dịch (PR #98, closure tài liệu #116). Danh sách ticket nằm trong [issues của nhiệm vụ](./tasks/done/24-category-content.md#issue). Phần cập nhật CMS/cửa hàng và triển khai chuyển đổi dữ liệu/bản dịch cần kế hoạch riêng, chưa tính vào nhiệm vụ này.
- Nhiệm vụ 25 là nhiệm vụ cha/điều phối của 26–37, 53, 105, 106, 125 và 126, không có PR triển khai riêng. Chỉ chuyển sang `tasks/done/` khi các nhiệm vụ đó đã `done` và kiểm thử end-to-end tổng thể trong spec đã đạt.
- Nhiệm vụ 28 là một vertical slice độc lập: quote nhận danh sách dòng trực tiếp; tích hợp Cart (26), GHN (32) và cấu hình vận hành là phần mở rộng.

## Thứ tự thực hiện

Cập nhật ngày 2026-12-23. Phase là nhóm thứ tự trong repo này. Trạng thái chỉ ghi trong frontmatter của file Ticket. Agent chạy song song tối đa năm worktree. Lát cắt COD và chuỗi COD tiếp theo đi theo [map quyết định](./initiatives/five-day-cod-slice/map.md); 29 tạm dừng tới sau 35 theo map đó; 102 đã xong (PR #233).

**Phase 0 (Foundation): đã xong** (52, 57, 58–64, 66–68).

**Phase 1: đã xong:** [51 movement khi trừ kho, danh sách Tồn kho và lịch sử biến động](./tasks/done/51-order-stock-movements-and-inventory-history.md) (PR #336); [55 gia cố transaction đặt đơn](./tasks/done/55-checkout-transaction-hardening.md) (PR #338); [73 `addressId` không phải UUID](./tasks/done/73-non-uuid-path-params.md) (PR #344).

**Phase 2: đã xong:** [30 Khách hàng xem đơn và huỷ đơn COD](./tasks/done/30-buyer-orders-view-and-cod-cancel.md) (PR #339); [53 Staff xử lý đơn COD](./tasks/done/53-staff-cod-order-operations.md) (PR #340). Sau lát cắt: 89 (PR #341), 116 (PR #342), 112 (PR #345), 88 (PR #346), 86 (PR #348).

**Phase 2, Hàng có sẵn và May đo** ([map quyết định](./initiatives/product-offerings/map.md)): [79 kèm Bảng số đo](./tasks/done/79-garment-type-fit-gender-size-charts.md) (xong, PR #317) → [80](./tasks/done/80-product-offerings-publish-rule.md) (xong, PR #318; Breaking Change, Contract Version `openapi-v0.16.0`; CMS và Storefront tự nâng bản pin) → [81](./tasks/done/81-fabrics-and-style-options.md) (xong, PR #323; Breaking Change ở chi tiết Sản phẩm) → [83](./tasks/done/83-suits.md) (xong, PR #324) → [122 danh sách Storefront](./tasks/done/122-storefront-offering-listing.md) (xong, PR #325; tách từ 80). [123 dọn tầng feature Product](./tasks/done/123-catalog-product-layering-cleanup.md) (xong, PR #327).

**Phase 2, Định danh theo ADR 0022 và ADR 0026** ([ADR 0022](../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md), [rà soát 2026-12-09](../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md)):

1. **Các Ticket của loạt:** [95](./tasks/done/95-drop-login-lockout.md), [94](./tasks/done/94-two-fixed-roles.md), [99](./tasks/done/99-client-surface-header.md), [96](./tasks/done/96-shared-email-tokens-and-set-password.md), [103](./tasks/done/103-signup-activation-and-consent.md), [98](./tasks/done/98-google-login-links-pending-account.md), [97](./tasks/done/97-staff-invitations.md), [100](./tasks/done/100-me-for-every-account.md), [101](./tasks/done/101-back-office-customers.md), [104](./tasks/todo/104-legacy-auth-data-conversion.md). Báo cáo module tại thời điểm 2026-12-10: [báo cáo Auth](../reports/module/2026-12-10-auth-module-report.md).
2. **Đóng sau cùng:** 104, vì phải chạy [runbook chuyển đổi](../guides/legacy-auth-conversion-runbook.md) trên DB thật trong đợt phát hành Auth phối hợp. 103 sở hữu phần bằng chứng đồng ý của compliance để 98 và 112 dùng lại; không đổi quyền sở hữu bảng sang Auth.
3. Phụ thuộc chức năng: 97 sau 94/96; 98 sau 96/103; 100 sau 94/96/104; 101 sau 94/96/97/104. Ticket 30 không còn chờ 103/98 vì ADR 0027 bỏ gắn đơn vãng lai; các lát cắt 112–117 dùng lại nền tảng tương ứng theo `blocked-by`. `blocked-by` trong từng ticket là nguồn chuẩn; số ticket mới không có nghĩa phải làm sau mọi số nhỏ hơn.
4. **Thứ tự merge cố định:** 95 → 94 → 99 → 96 → 103 → 98 → 104 (migration) → 97 → 100 → 101. Ngày 2026-12-10 chủ dự án đổi 98 lên trước 104: 98 chỉ chờ 96 và 103 (đã xong) và đã có PR; 104 làm trên `dev` đã có 98. Tài khoản `ACTIVE` chưa xác thực email vẫn bị từ chối Google login (`401 Email is not verified`) tới khi migration của 104 chạy và chuyển chúng sang `PENDING`. PR sau cập nhật theo PR trước; migration chưa phát hành được tạo lại khi cần. Không sửa migration đã áp dụng. Các ticket cùng sửa `users`/`session.service.ts` cần đối chiếu lại source khi bắt đầu. 107 (từ báo cáo Auth) không nằm trong chuỗi này và không phá tương thích.
5. **Merge khác với triển khai.** 94, 99, 103, 98, 97, 100 phá tương thích. CMS và Storefront là client bên ngoài, pin Contract Version; Backend chỉ triển khai khi chủ các client đó báo sẵn sàng với Contract Version cuối của loạt. PR trung gian được giữ handler/bảng cũ để kiểm thử, nhưng không chạy migration hay triển khai riêng. Bản cuối gỡ route cũ, không giữ hai bộ API.
6. **Điều kiện phát hành:** kiểm Contract Version cuối, header, `/me`, path `/set-password`, checkbox/`consent_required`, `PRIVACY_POLICY_VERSION` khớp nội dung chính sách đang hiển thị, CORS/cookie; thử E2E liên repo. Sao lưu/thử khôi phục trước chuyển đổi; dừng phục vụ Auth cũ khi chạy migration/chuyển ứng dụng; chỉ mở lại sau smoke test các luồng đăng nhập/kích hoạt/Google/đổi mật khẩu và thu hồi phiên. 101 chỉ thêm route nhưng vẫn thuộc bản Auth hoàn chỉnh. Kế hoạch này không tự cho phép chạy migration, deploy hay ghi GitHub.

**Phase 3 (chuỗi COD, chốt 2026-12-23):** [125 outbox](./tasks/done/125-transactional-outbox.md) (xong, PR #350) ∥ [126 Khoản thu COD](./tasks/done/126-cod-receivables.md) (xong, PR #351) → [32 GHN](./tasks/done/32-ghn-fulfillment.md) (xong, PR #360) → [33 Staff xử lý đơn](./tasks/done/33-staff-order-operations.md) (xong, PR #365) → [34 Đổi trả và Hoàn tiền](./tasks/done/34-returns-refunds.md) → [35 email](./tasks/todo/35-order-notifications.md) ∥ [114 xoá dữ liệu](./tasks/todo/114-data-erasure-requests.md) ∥ [117 báo cáo kế toán](./tasks/todo/117-accounting-reports-exports.md).

**Phase 4 (thanh toán online):** [29](./tasks/todo/29-online-payment/spec.md) sau 35, rồi [106](./tasks/todo/106-buyer-cancellation-online.md).

**Phase 5:** 36 đóng khi 114 và 117 xong. 25 đóng sau cùng, khi 26–37, 53, 105, 106, 125 và 126 đã `done` và kiểm thử end-to-end tổng thể đạt.

### Không làm (`tasks/wontfix/`)

| #   | Nhiệm vụ                                                                                                        | Lý do                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 11  | [Triển khai backend miễn phí (Render + Neon)](./tasks/wontfix/11-deploy-render-free.md)                         | AWS staging ở Phase 3 của kế hoạch phát hành thay cho bản demo                  |
| 54  | [Đăng nhập Google tôn trọng khoá tài khoản](./tasks/wontfix/54-google-login-lock-check.md)                      | ADR 0022 bỏ khoá đăng nhập (2026-12-07); không còn khoá để tôn trọng            |
| 56  | [Dọn hai ngoại lệ còn lại của kiến trúc chung](./tasks/wontfix/56-application-boundary-cleanup.md)              | Kế hoạch phát hành (2026-12-01) hoãn đến sau khi MVP go-live; mở lại khi đó     |
| 69  | [Đọc giỏ vãng lai phải gia hạn 30 ngày](./tasks/wontfix/69-guest-cart-read-extends-ttl.md)                      | ADR 0027 bỏ Giỏ hàng vãng lai (2026-12-09); Ticket 105 gỡ code                  |
| 71  | [Giỏ vãng lai hết hạn trả giỏ trống mới thay vì 409](./tasks/wontfix/71-expired-guest-cart-session.md)          | ADR 0027 bỏ Giỏ hàng vãng lai (2026-12-09); Ticket 105 gỡ code                  |
| 90  | [Lưu hash của `sessionId` giỏ vãng lai, không lưu nguyên văn](./tasks/wontfix/90-hash-guest-cart-session.md)    | ADR 0027 bỏ Giỏ hàng vãng lai (2026-12-09); Ticket 105 gỡ code                  |
| 31  | [Huỷ đơn COD của Khách hàng và hoàn nghĩa vụ](./tasks/wontfix/31-buyer-cancellation.md)                         | Gộp vào Ticket 30 (2026-12-15)                                                  |
| 65  | [Danh sách Tồn kho và lịch sử biến động cho Back-office](./tasks/wontfix/65-inventory-list-movement-history.md) | Gộp vào Ticket 51 (2026-12-15)                                                  |
| 70  | [Giỏ từ chối Biến thể của Sản phẩm không đang bán](./tasks/wontfix/70-cart-rejects-inactive-product.md)         | Gộp vào Ticket 105 (2026-12-15)                                                 |
| 72  | [`itemId` của giỏ không phải UUID trả 404 hoặc 400](./tasks/wontfix/72-cart-item-id-uuid.md)                    | Gộp vào Ticket 105 (2026-12-15)                                                 |
| 74  | [`addressId` không phải UUID trả 404 hoặc 400](./tasks/wontfix/74-me-address-id-uuid.md)                        | Gộp vào Ticket 73 (2026-12-15)                                                  |
| 82  | [Bảng số đo](./tasks/wontfix/82-size-charts.md)                                                                 | Gộp vào Ticket 79 (2026-12-15)                                                  |
| 84  | [Danh sách Storefront cho Phương thức bán](./tasks/wontfix/84-storefront-offering-listing.md)                   | Gộp vào Ticket 80 (2026-12-15); phần còn lại tách thành Ticket 122 (2026-12-18) |
| 87  | [Checkout khoá giỏ và đóng giỏ sau khi đặt đơn](./tasks/wontfix/87-checkout-locks-and-closes-cart.md)           | Gộp vào Ticket 55 (2026-12-15)                                                  |
| 91  | [Sinh lại Mã đơn khi trùng](./tasks/wontfix/91-retry-order-number-conflict.md)                                  | Gộp vào Ticket 55 (2026-12-15)                                                  |
| 92  | [Bỏ `PaymentModule` khỏi `imports` của `CheckoutModule`](./tasks/wontfix/92-checkout-drop-payment-import.md)    | Gộp vào Ticket 55 (2026-12-15)                                                  |
| 109 | [Lint chặn `utils/` import cửa HTTP hoặc `data/`](./tasks/wontfix/109-lint-utils-imports.md)                    | Gộp vào Ticket 57 (2026-12-15)                                                  |
| 113 | [Cấu hình vận hành và lịch sử thay đổi](./tasks/wontfix/113-admin-settings-history.md)                          | Gộp vào Ticket 89 (2026-12-15)                                                  |
| 115 | [Xác minh và ẩn danh đơn lịch sử chưa gắn Tài khoản](./tasks/wontfix/115-legacy-order-erasure-support.md)       | Gộp vào Ticket 114 (2026-12-15)                                                 |

### Mức độ xác nhận

Nhiệm vụ 01–05, 09–10, 78, 85 và 93 đã có PR hợp nhất nhưng thiếu báo cáo nghiệm thu theo từng nhiệm vụ: 02–05, 09, 10, 78, 85, 93 chưa có `## Kết quả`; 01 có mục này nhưng còn khung trống. Vì vậy `done` ở các mục này dựa trên việc đã hợp nhất và bằng chứng kiểm thử tổng hợp, không phải báo cáo đầy đủ từng tiêu chí.

### Phần giao nhau và đánh số

- Trước đây thư mục `21-category-content` dùng trùng số với nhiệm vụ `21-product-slug-gender` đã hoàn thành. Nhiệm vụ danh mục đã được chuyển thành nhiệm vụ 24; các liên kết và danh sách đã cập nhật.
- Nhiệm vụ 21 đã bổ sung chức năng lọc sản phẩm theo danh mục con. Nhiệm vụ 24 mở rộng quy tắc cho nhánh bị ẩn và xử lý nhất quán giữa danh mục với sản phẩm; đây là phần phát triển thêm, không phải triển khai lại hành vi cũ.
- Nhiệm vụ 24 dùng lại chức năng tải ảnh Cloudinary từ nhiệm vụ 20. Nhiệm vụ 22 (giá khuyến mãi) và nhiệm vụ 23 (voucher) giải quyết các nghiệp vụ khác nhau, không trùng lặp.
