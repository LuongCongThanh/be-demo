# Quyết định kiến trúc (ADR)

> **Tài liệu chính thống**: phải tuân theo khi code.

Mỗi ADR theo khuôn ở [docs-structure.md](../../agents/docs-structure.md) mục ADR: frontmatter `status`, `date`, `implementation`, `supersedes`, `superseded-by`, rồi các mục `Bối cảnh`, `Quyết định`, `Các phương án đã cân nhắc`, `Hệ quả`.

- Đọc `implementation` trước khi dựa vào một ADR. ADR `partial` hoặc `not-started` có mục `Trạng thái triển khai`: phần ghi "chưa có" không phải hành vi hiện tại của code.
- Không viết lại ADR đã `accepted`. Muốn đổi quyết định thì viết ADR mới thay nó và ghi `supersedes`/`superseded-by` hai chiều.

| ADR                                                                 | Quyết định                                                                                                                              | `implementation` |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| [0001](./0001-category-delete-restrict.md)                          | Xoá Danh mục yêu cầu gán lại Sản phẩm và Danh mục con trước                                                                             | `done`           |
| [0002](./0002-uri-versioned-api-contract.md)                        | Dùng hợp đồng API versioned theo URI                                                                                                    | `done`           |
| [0003](./0003-inventory-reservations-and-transactional-outbox.md)   | Dùng Giữ hàng tường minh và transactional outbox                                                                                        | `partial`        |
| [0004](./0004-payment-gateways-vnpay-momo-cod.md)                   | Thanh toán qua VNPay, MoMo và COD sau một ranh giới Cổng thanh toán trung lập                                                           | `partial`        |
| [0005](./0005-four-actor-authorization-model.md)                    | Phân quyền theo bốn vai trò: guest, customer, staff, admin                                                                              | `done`           |
| [0006](./0006-manual-refund-mvp-scope.md)                           | Hoàn tiền MVP: ghi nhận thủ công, yêu cầu Hoàn tiền tự tạo cho khoản thu sai                                                            | `not-started`    |
| [0007](./0007-outbox-done-means-downstream-ack.md)                  | Một outbox event chỉ "xong" khi có downstream acknowledgement, không phải khi enqueue                                                   | `not-started`    |
| [0008](./0008-redis-outage-degrades-not-unready.md)                 | Redis mất kết nối chỉ làm suy giảm tính năng, không bao giờ đánh dấu API replica là unready                                             | `partial`        |
| [0009](./0009-cart-row-lock-over-optimistic-version.md)             | Dùng row lock cho Giỏ hàng khi checkout, không dùng cột version                                                                         | `partial`        |
| [0010](./0010-stock-decremented-at-order-awaiting-dispatch.md)      | Trừ Tồn kho khi đơn được xác lập, theo dõi phần đã bán là Hàng chờ xuất                                                                 | `partial`        |
| [0011](./0011-guest-identity-by-order-code-and-phone.md)            | Khách vãng lai được nhận diện bằng Mã đơn + số điện thoại; đơn chỉ gắn vào Tài khoản qua email đã xác thực. Thay bởi 0027               | `partial`        |
| [0012](./0012-order-line-snapshot-and-voucher-allocation.md)        | Dòng đơn hàng lưu bản chụp giá và phần Voucher được phân bổ tại thời điểm đặt                                                           | `done`           |
| [0013](./0013-checkout-must-match-confirmed-quote.md)               | Đơn chỉ được tạo khi khớp Tính thử Người mua đã xác nhận                                                                                | `partial`        |
| [0014](./0014-shared-agent-flow-native-adapters.md)                 | Một quy trình chung cho mọi AI agent, mỗi agent cấu hình theo kiểu riêng. Thay một phần bởi 0034                                        | `done`           |
| [0015](./0015-one-layered-architecture-for-every-module.md)         | Một kiến trúc nhiều tầng cho mọi module                                                                                                 | `partial`        |
| [0016](./0016-clock-port-for-time-based-rules.md)                   | Thời gian nghiệp vụ đi qua `Clock` port                                                                                                 | `not-started`    |
| [0017](./0017-store-fault-returns-without-replacement-orders.md)    | Đổi trả do lỗi cửa hàng: có ngoại lệ, nhưng không có đơn thay thế ở MVP                                                                 | `not-started`    |
| [0018](./0018-cod-refund-without-stored-bank-account.md)            | Hoàn tiền COD bằng chuyển khoản không lưu số tài khoản ngân hàng                                                                        | `not-started`    |
| [0019](./0019-product-lifecycle-with-toggled-offerings.md)          | Sản phẩm một vòng đời, Phương thức bán chỉ bật hoặc tắt                                                                                 | `partial`        |
| [0020](./0020-suit-links-products-and-cart-holds-only-variants.md)  | Bộ vest là Sản phẩm liên kết các món; Giỏ hàng và Đơn hàng chỉ có Biến thể                                                              | `partial`        |
| [0021](./0021-rbac-permissions-per-route.md)                        | Back-office phân quyền theo Quyền của Vai trò do Admin cấu hình                                                                         | `done`           |
| [0022](./0022-two-fixed-roles-and-link-based-activation.md)         | Back-office chỉ có hai Vai trò cố định; mọi Tài khoản đặt mật khẩu qua link gửi tới email                                               | `not-started`    |
| [0023](./0023-split-identity-into-auth-and-user-profile.md)         | Tách `identity` thành `auth` và `user-profile`, chia bảng `users` theo cột                                                              | `done`           |
| [0024](./0024-plain-names-for-module-layer-folders.md)              | Thư mục lớp trong module dùng tên `api`, `services`, `models`, `data`; gom theo nhóm việc và theo công nghệ. Thay một phần bởi 0029     | `partial`        |
| [0025](./0025-optional-error-code-for-client-branching.md)          | Response lỗi có `code` tuỳ chọn, chỉ khi client phải rẽ nhánh; lỗi chống dò tài khoản không có `code`                                   | `not-started`    |
| [0026](./0026-auth-legacy-consent-and-coordinated-release.md)       | Bảo toàn mật khẩu cũ, bù bằng chứng đồng ý và phát hành Auth cùng Backend–CMS–Storefront                                                | `not-started`    |
| [0027](./0027-customer-account-required-to-buy.md)                  | Chỉ Khách hàng đã đăng nhập mới có Giỏ hàng và đặt đơn; bỏ mua hàng không cần Tài khoản. Thay một phần bởi 0032                         | `done`           |
| [0028](./0028-standalone-repository.md)                             | be-demo là repo độc lập; tự sở hữu luật kiểm thử, git policy và quy trình Ticket; CMS, Storefront là client theo Contract Version       | `done`           |
| [0029](./0029-module-helper-files-grouped-by-kind.md)               | File phụ trợ gom theo loại: một `utils/` ở gốc module; `decorators/`, `mappers/` trong lớp dùng chúng. Thay một phần 0024               | `partial`        |
| [0030](./0030-backend-records-current-policy-version.md)            | Client chỉ gửi `consent`; Backend ghi `PRIVACY_POLICY_VERSION` đang hiệu lực vào Bằng chứng đồng ý. Thay một phần 0026                  | `done`           |
| [0031](./0031-dev-seed-moves-admin-to-bootstrap-email.md)           | Ngoài production, seed chuyển Admin có email khác sang email và mật khẩu bootstrap. Thay một phần 0023                                  | `done`           |
| [0032](./0032-legacy-unlinked-orders-kept-and-erased-on-request.md) | Giữ nguyên Đơn hàng lịch sử chưa gắn Tài khoản; chỉ ẩn danh theo yêu cầu đã xác minh từng đơn. Thay một phần 0027                       | `not-started`    |
| [0033](./0033-category-leaf-only-enforced-with-tree-lock.md)        | Sản phẩm chỉ gán vào Danh mục lá, kiểm trong ứng dụng dưới khoá cây Danh mục; không trigger DB                                          | `done`           |
| [0034](./0034-global-third-party-skills.md)                         | Skill bên thứ ba cài toàn cục; repo chỉ giữ overlay `delivering-tickets-be-demo`; bỏ `feature`/`ship` và `agents:*`. Thay một phần 0014 | `done`           |
| [0035](./0035-inventory-reads-catalog-and-profile-through-ports.md) | `inventory` đọc Biến thể và tên người thực hiện qua Port `VariantDirectory`, `ActorDirectory`, ghép ở composition root                  | `done`           |
| [0036](./0036-checkout-reads-settings-through-port.md)              | `checkout` đọc phí ship dự phòng, ngưỡng miễn phí ship, hạn mức COD qua Port `CheckoutSettings`, ghép ở composition root                | `done`           |
