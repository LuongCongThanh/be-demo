---
status: accepted
date: 2026-12-09
implementation: done
supersedes: [0005, 0009, 0011]
superseded-by: [0032]
---

# Chỉ Khách hàng đã đăng nhập mới có Giỏ hàng và đặt đơn

## Bối cảnh

[ADR 0011](./0011-guest-identity-by-order-code-and-phone.md) cho mua hàng không cần Tài khoản: Giỏ hàng vãng lai (header `X-Cart-Session`), Gộp giỏ khi đăng nhập, phiên 30 phút sau khi đặt, tra cứu đơn bằng Mã đơn + số điện thoại, gắn đơn vãng lai vào Tài khoản qua email đã xác thực, và xin đồng ý xử lý dữ liệu ở checkout. Giỏ hàng vãng lai và Gộp giỏ đã có trong code; phiên 30 phút, tra cứu đơn và gắn đơn theo email thì chưa (ADR 0011 `partial`, Ticket 30 còn `todo`).

Fashion Store là tiệm may suit (sơ mi, quần áo vest); bán online là kênh bán chính. Chủ dự án quyết định bỏ mua hàng không cần Tài khoản ngày 2026-12-09.

## Quyết định

- Thêm vào Giỏ hàng, đặt đơn, xem và huỷ đơn đều cần Khách hàng Hoạt động đang đăng nhập storefront (BR-CRT-01, BR-ORD-12). Người chưa đăng nhập chỉ xem, tìm và lọc Sản phẩm.
- Bỏ Giỏ hàng vãng lai và Gộp giỏ (BR-CRT-02, BR-CRT-03, US-203, US-204).
- Bỏ phiên 30 phút sau khi đặt và tra cứu đơn bằng Mã đơn + số điện thoại (US-401, BR-ORD-10.4).
- Bỏ việc gắn đơn vãng lai vào Tài khoản theo email (BR-ORD-08). _Thay một phần bởi [ADR 0032](./0032-legacy-unlinked-orders-kept-and-erased-on-request.md): chỉ áp cho Đơn hàng mới; Đơn hàng lịch sử chưa gắn Tài khoản được giữ nguyên._ Mỗi Đơn hàng thuộc đúng một Tài khoản Khách hàng, là Tài khoản đặt đơn (BR-ORD-12).
- Đồng ý xử lý dữ liệu cá nhân chỉ xin khi đăng ký Tài khoản, bằng form hoặc lần đầu đăng nhập Google; checkout không hỏi lại (CMP-01).
- Lượt dùng Voucher vẫn đếm theo Tài khoản hoặc số điện thoại liên hệ của đơn (BR-VCH-07), để một người không dùng nhiều Tài khoản lấy thêm lượt.
- Mã đơn vẫn ngẫu nhiên, không đoán được (BR-ORD-03).

## Các phương án đã cân nhắc

- Giữ mua hàng không cần Tài khoản theo ADR 0011: bị thay bởi quyết định này.
- Giữ Giỏ hàng vãng lai và Gộp giỏ, chỉ bắt đăng nhập ở bước checkout: ít ma sát hơn cho người mua và dùng lại được code giỏ hiện có, nhưng chủ dự án chọn bắt đăng nhập từ bước thêm vào giỏ.

## Hệ quả

- Bỏ được phiên truy cập đơn ngắn hạn, giới hạn tra cứu đơn theo IP, luồng gắn đơn theo email, kênh đồng ý `checkout` và header `X-Cart-Session`. _Thay một phần bởi [ADR 0032](./0032-legacy-unlinked-orders-kept-and-erased-on-request.md): Đơn hàng lịch sử chưa gắn vẫn tồn tại và có luồng Yêu cầu xoá riêng._ Mọi Đơn hàng có Tài khoản nên lịch sử đơn và Yêu cầu xoá dữ liệu không còn trường hợp đơn chưa gắn.
- Người mua lần đầu phải đăng ký và kích hoạt qua email, hoặc đăng nhập Google, trước khi thêm vào giỏ. Việc này có thể làm giảm tỉ lệ chuyển đổi (KPI G1 ở `business/01-vision-scope.md`). Vì online là kênh bán chính, cần theo dõi G1 sau khi phát hành.
- Khoá Tài khoản Khách hàng giờ chặn cả việc mua hàng bằng Tài khoản đó; người bị khoá phải đăng ký bằng email khác mới mua được. Chặn theo số điện thoại vẫn không thuộc MVP.
- Khi tài liệu kiến trúc và `business/` mâu thuẫn, `business/` thắng.

## Trạng thái triển khai

- Xong ở [Ticket 105](../../supporting/plan/tasks/done/105-remove-guest-checkout.md): giỏ (`/cart/me*`) và checkout chỉ cho Khách hàng Hoạt động đã đăng nhập; đã gỡ `X-Cart-Session`, `POST /cart/merge`, giỏ vãng lai cùng TTL và kênh đồng ý `checkout`. Giỏ vãng lai cũ bị xoá khi migrate; `orders.user_id` và `checkout_quotes.user_id` vẫn nullable để bảo toàn Đơn hàng lịch sử, không gán chủ cho dữ liệu cũ.
