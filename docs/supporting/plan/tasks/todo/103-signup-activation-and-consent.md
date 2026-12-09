---
status: in-progress
pr:
blocked-by: [96-shared-email-tokens-and-set-password]
---

# Replace signup with link activation and consent evidence

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Tách phần đăng ký–kích hoạt–đồng ý dữ liệu của Ticket 96 cũ. Nguồn: US-501, US-503, US-1203, CMP-01/02, [business/07 §3.1, §3.5](../../../../canonical/business/07-identity-access.md), [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md). Luồng này phải có trước khi Ticket 104 chuyển Khách hàng cũ sang `PENDING`.

**Phạm vi.**

- [ ] Triển khai phần bằng chứng đồng ý của `compliance` (thuộc `administration`): bảng `consents` theo `architecture/11-database.md`, ghi chỉ thêm, cùng interface đọc bằng chứng và ghi đồng ý dùng chung cho Auth và checkout. `auth` điều phối qua Port; adapter do `compliance` sở hữu được ghép ở composition root, không import service/DTO nội bộ giữa module và không tạo vòng Nest module. Ngoại lệ phụ thuộc giới hạn ở [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md); Ticket 36 dùng lại, không tạo cơ chế lưu thứ hai.
- [ ] Cấu hình `PRIVACY_POLICY_VERSION` là phiên bản Backend chấp nhận khi **thu đồng ý mới**; không mặc định phiên bản giả. Khi triển khai, validate chuỗi không rỗng lúc startup, đồng bộ `.env.example`. Frontend gửi `policyVersion` của nội dung đã hiển thị; checklist phát hành kiểm tra khớp Backend. Không thay phiên bản client gửi bằng giá trị Backend rồi coi là cùng một bằng chứng.
- [ ] `POST /auth/register` body `{ email, fullName, consent, policyVersion, locale }`. Thiếu `consent=true`, phiên bản thiếu hoặc không khớp cấu hình: `400`, kiểm đầu vào như nhau trước khi phân nhánh email. Họ tên bắt buộc, không nhận mật khẩu/số điện thoại. Mọi request hợp lệ nhận cùng phản hồi `202` "Kiểm tra email để kích hoạt tài khoản":
  - Email mới: một giao dịch tạo Khách hàng `PENDING`, `password_hash=null`, `phone=null`, đặt `emailLocale`/`interfaceLocale` theo `locale`, ghi đồng ý `purpose=data_processing`, `granted=true`, đúng `policy_version`, `channel=signup`, thời điểm server; tạo Link kích hoạt. Gửi thư sau commit.
  - Khách hàng `PENDING` đã tồn tại: chỉ thay Link kích hoạt, không ghi đè hồ sơ, ngôn ngữ hoặc bổ sung Bằng chứng đồng ý thay chủ Tài khoản. Đăng ký lại không được bỏ qua bước thu đồng ý khi kích hoạt Tài khoản cũ.
  - Khách hàng `ACTIVE`/`DISABLED` hoặc Tài khoản nội bộ: không đổi Tài khoản, gửi thư "có người vừa thử đăng ký". Email Đã ẩn danh do Ticket 36 bổ sung nhánh không gửi thư.
- [ ] Hai đăng ký đồng thời cùng email vẫn cùng phản hồi `202`, không lọt lỗi unique `409`, không tạo hai Tài khoản/bằng chứng ban đầu. Tạo lại token dùng quy tắc tuần tự hoá của Ticket 96.
- [ ] `POST /auth/resend-activation` `{ email }` luôn cùng phản hồi; chỉ Khách hàng `PENDING` nhận link mới. Không tạo Bằng chứng đồng ý. Giữ giới hạn theo email/IP và test rate limit của đăng ký, gửi lại, quên mật khẩu; không tuyên bố đã có Redis-backed throttling.
- [ ] Mở rộng `POST /auth/set-password` của 96: sau khi kiểm Link kích hoạt hợp lệ và đúng `CUSTOMER PENDING`, nếu thiếu bằng chứng `data_processing`, `granted=true`, có phiên bản/thời điểm/kênh và gắn đúng Tài khoản thì yêu cầu `consent=true` và `policyVersion` đang được chấp nhận. Thiếu, từ chối hoặc phiên bản không khớp: `400`, `code: consent_required`; không dùng token, đổi mật khẩu, kích hoạt hay cấp phiên. Client hiện chính sách và checkbox không tick sẵn, rồi gửi lại cùng token. Không thêm endpoint kiểm token riêng; kiểm link trước nhánh thiếu đồng ý.
- [ ] Thu đồng ý từ Link kích hoạt: ghi bằng chứng `channel=account` trong cùng giao dịch dùng token, đặt mật khẩu, xác thực email, kích hoạt và cấp phiên. Đọc quyết định đồng ý còn hiệu lực, không lấy dòng `granted=true` cũ nếu đã rút đồng ý cùng mục đích về sau. Bằng chứng đã có không bị sửa hay tự hết hiệu lực vì phiên bản cấu hình đổi; đây chỉ là bù bằng chứng thiếu, không thu lại đồng ý của mọi Tài khoản `ACTIVE`.
- [ ] `POST /auth/forgot-password`: `ACTIVE` nhận link đặt lại (kể cả Khách hàng Google chưa có mật khẩu); Khách hàng `PENDING` nhận Link kích hoạt; `DISABLED`, nội bộ `PENDING`, email không tồn tại không nhận thư. Luôn cùng phản hồi chung. Link `{FRONTEND_URL|CMS_URL}/set-password?token=…` theo loại Tài khoản, không chọn bề mặt từ dữ liệu client.
- [ ] Chuyển mọi producer/consumer token sang bảng mới của 96 rồi gỡ `verify-email`, `resend-verification`, `reset-password`, mã 6 chữ số, `MAX_VERIFY_ATTEMPTS` và hai bảng token cũ. Không chuyển token cũ: mã cũ không còn route, link reset cũ hết hỗ trợ ở đợt chuyển đổi; ghi trong checklist phát hành. Không gỡ `refresh_tokens`.
- [ ] Đồng bộ job/retention: không xoá lịch sử `auth_email_tokens` theo quy tắc dọn reset/verification cũ; Ticket 97 cần dòng Lời mời mới nhất để suy ra trạng thái.
- [ ] Email theo business/07 §5: Khách hàng vi/en, nội bộ tiếng Việt. Gửi sau commit; lỗi gửi không rollback trạng thái, không log raw token; thử lại bằng gửi lại/quên mật khẩu.
- [ ] Test mail sink mọi nhánh và cùng status/body phản hồi; link sai luôn `invalid_link` trước lỗi consent; thiếu/sai phiên bản không dùng link; gửi lại thành công sau khi tick đúng; rollback không để lại bằng chứng/phiên; đăng ký lại Tài khoản cũ không tự tạo bằng chứng; hai kích hoạt đồng thời không tạo hai bằng chứng/phiên. Kiểm phiên bản lưu đúng bản client đã thấy.
- [ ] Cập nhật tài liệu Auth, compliance, database, cấu hình và phần trạng thái ADR 0025/0026. Ghi yêu cầu UI cho Storefront Ticket 81 và CMS Ticket 13; frontend triển khai ở repo tương ứng.

**Ngoài phạm vi.** Chuyển dữ liệu cũ (104); Google (98); Lời mời (97); gắn đơn (30); chặn email Đã ẩn danh, xoá dữ liệu và đồng ý lúc checkout (36). `ip_hmac` nullable theo schema; không lưu IP thô hoặc dựng secret HMAC mặc định.

**Thứ tự merge và phát hành.** Sau 96, trước 104/98 theo [README](../../README.md#thứ-tự-thực-hiện). Cùng đợt triển khai Backend–CMS–Storefront; không triển khai riêng khi UI chưa hỗ trợ `policyVersion`, `consent_required` và path mới.

**Tiêu chí hoàn tất.**

- [ ] OpenAPI khai body mới, `202` đăng ký và `consent_required`; không còn ba route cũ. Breaking Change.
- [ ] Không còn producer/consumer hoặc job phụ thuộc hai bảng token đã gỡ.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt khi triển khai.

## Kế hoạch

Làm tuần tự trên một nhánh, mỗi lát một commit:

1. **Bằng chứng đồng ý.** Module `administration` (feature `compliance`), bảng `consents` (enum `ConsentPurpose`, `ConsentChannel` viết hoa; CHECK `user_id`/`order_id`; FK RESTRICT; chỉ thêm). Class công khai `AdministrationService`: `acceptsPolicyVersion`, `hasDataProcessingConsent` (dòng `data_processing` mới nhất của Tài khoản là `granted=true`), `recordConsent`. `auth` khai Port `ConsentEvidence`; `src/composition/consent-evidence.module.ts` (`@Global`) ghép Port vào `AdministrationService` bằng `useFactory` có kiểu, nên `auth` và `compliance` không import nhau. `PRIVACY_POLICY_VERSION` bắt buộc.
2. **Đăng ký và gửi lại.** `POST /auth/register` `{ email, fullName, consent, policyVersion, locale }` → `202` chung. Email mới: một giao dịch tạo `PENDING`, ghi đồng ý `SIGNUP`, phát Link kích hoạt. Trùng unique khi đăng ký đồng thời chuyển sang nhánh Tài khoản đã có. `PENDING`: chỉ thay link. Còn lại: thư "có người thử đăng ký". `POST /auth/resend-activation`.
3. **`set-password` thu đồng ý.** Link hợp lệ trước; kích hoạt thiếu bằng chứng cần `consent=true` + phiên bản chấp nhận, không thì `400 consent_required`; ghi đồng ý `ACCOUNT` trong cùng giao dịch.
4. **Quên mật khẩu và gỡ đường cũ.** `forgot-password` phát link 96 theo trạng thái. Gỡ `verify-email`, `resend-verification`, `reset-password`, mã 6 chữ số, `MAX_VERIFY_ATTEMPTS`, `password_reset_tokens`, `email_verification_tokens`. Thư vi/en theo business/07 §5.
5. **Tài liệu.** Auth, compliance, database, cấu hình, ADR 0025/0026, yêu cầu UI cho Storefront 81 và CMS 13.

## Kết quả

Chưa triển khai. Tách từ Ticket 96 theo quyết định rà soát ngày 2026-12-09.
