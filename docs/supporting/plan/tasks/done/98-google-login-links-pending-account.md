---
status: done
pr: #259
blocked-by: [96-shared-email-tokens-and-set-password, 103-signup-activation-and-consent]
---

# Google login activates a pending customer and asks for missing consent

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Google hiện tạo Khách hàng thiếu đồng ý dữ liệu, từ chối Khách hàng chưa xác thực. US-502 và [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md) yêu cầu kích hoạt `PENDING`, bù bằng chứng thiếu và giữ dữ liệu cũ theo Ticket 104. Dùng cơ chế token/cấp phiên của 96 và interface consent/phiên bản của 103.

**Phạm vi.**

- [x] Body `{ idToken, consent?, policyVersion?, locale? }`; giữ xác minh subject, audience và email đã xác thực qua `GoogleIdentityVerifier`. Header/bề mặt theo 99; không trả `consent_required` trước khi xác minh Google và kiểm Tài khoản được phép.
- [x] Email chưa có Tài khoản: thiếu `consent=true` hoặc phiên bản không được chấp nhận thì `400`, `code: consent_required`, không tạo Tài khoản hay cấp phiên. Có đủ thì một giao dịch tạo `CUSTOMER ACTIVE`, `password_hash=null`, `phone=null`, `email_verified_at=now`, liên kết subject, đặt ngôn ngữ (`locale`, mặc định `vi`), ghi bằng chứng `channel=signup`, cấp phiên. Không tạo mật khẩu ngẫu nhiên/điện thoại giả.
- [x] Khách hàng `PENDING`: sau khi kiểm danh tính và subject, thiếu Bằng chứng đồng ý hợp lệ thì cùng `400 consent_required`; client hiện chính sách/checkbox không tick sẵn rồi gọi lại với đúng phiên bản. Chưa đồng ý thì không liên kết, kích hoạt, dùng/thu hồi link hoặc cấp phiên. Khi có đủ: khoá Tài khoản, kiểm lại trạng thái/subject/bằng chứng trong giao dịch, ghi đồng ý thiếu (`channel=account`), liên kết Google, chuyển `ACTIVE`, xác thực email, thu hồi Link kích hoạt, cấp phiên với version hiện tại.
- [x] Khách hàng `ACTIVE`: liên kết nếu chưa và đăng nhập, không xoá mật khẩu hay tự ép thu lại đồng ý của toàn bộ dữ liệu cũ. Subject đã liên kết khác subject trong idToken: `401` lỗi chung **ở cả ACTIVE lẫn PENDING**, không ghi đè liên kết.
- [x] `DISABLED`, Tài khoản nội bộ, sai thông tin Google: `401` lỗi chung như sai mật khẩu, không có `code`. Tài khoản Đã ẩn danh do 36 bổ sung nhánh tương tự.
- [x] Link kích hoạt cũ sau Google không đặt lại mật khẩu hay thay trạng thái được.
- [x] Tuần tự hoá với set-password, khoá/đổi email và refresh theo 96. Nếu hai Google/register cùng tạo email, xử lý xung đột unique bằng đọc lại và kiểm quy tắc, không bỏ qua subject/consent. Không cấp phiên từ snapshot Tài khoản đã cũ.
- [x] Unit giả `GoogleIdentityVerifier`: tạo mới, thiếu/từ chối đồng ý, phiên bản sai, `PENDING` có/thiếu bằng chứng, `ACTIVE`, subject khác ở cả hai trạng thái, `DISABLED`/nội bộ/Google không hợp lệ. E2e `consent_required` rồi thành công, đúng phiên bản lưu; không có mutation khi thiếu consent; email/Google kích hoạt đồng thời không dùng được link cũ hoặc tạo hai lần kích hoạt; khoá đồng thời không sống lại Tài khoản/phiên.
- [x] Cập nhật OpenAPI, tài liệu nghiệp vụ/Auth và phần trạng thái ADR 0026 khi triển khai. UI Google của Storefront phải gửi phiên bản và xử lý nhánh bổ sung đồng ý (việc của repo Storefront, xem `## Kết quả`).

**Ngoài phạm vi.** Header/bề mặt (99); dữ liệu cũ (104); email Đã ẩn danh (36); gắn đơn vãng lai (bỏ theo ADR 0027); thu lại đồng ý hàng loạt từ Khách hàng `ACTIVE`.

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện); sau 96/103. Chỉ triển khai khi cả ba ứng dụng sẵn sàng theo ADR 0026.

**Tiêu chí hoàn tất.**

- [x] OpenAPI có `consent`, `policyVersion`, `locale`, lỗi `consent_required`. Breaking Change của lần tạo/kích hoạt cần đồng ý.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt khi triển khai.

## Kế hoạch

Đối chiếu mã ngày 2026-12-10: `GoogleLoginService` còn tạo Khách hàng với mật khẩu ngẫu nhiên, `phone='0000000000'`, không đồng ý; từ chối `PENDING`; không khoá dòng `users` trước khi cấp phiên.

1. `AccountRepository`: tìm theo subject trước rồi mới theo email (không lấy ngẫu nhiên khi hai Tài khoản khớp); `createGoogleCustomer` (`password_hash`/`phone` null, ngôn ngữ, email đã xác thực, subject; đụng unique `email` hoặc `google_subject` → `ConflictError`); `linkGoogle(id, { googleSubject, activate, emailVerifiedAt })`.
2. `EmailTokenRepository.revokeUsable(userId, type)` thu hồi Link kích hoạt còn dùng được.
3. `GoogleLoginService.googleLogin(input, surface)`: xác minh Google → tìm Tài khoản → (chưa có) `requireConsent` rồi một giao dịch tạo + ghi `SIGNUP` + cấp phiên; đụng unique thì đọc lại và đi nhánh Tài khoản đã có → (đã có) một giao dịch khoá dòng `users`, kiểm lại loại/trạng thái/subject, `PENDING` thiếu bằng chứng thì `requireConsent`, liên kết/kích hoạt, thu hồi link, ghi `ACCOUNT`, cấp phiên từ bản ghi sau khi ghi.
4. Giữ lỗi `401 Email is not verified` cho Tài khoản `ACTIVE` chưa xác thực email (dữ liệu cũ, Ticket 104 chuyển sang `PENDING`).
5. DTO `consent?`, `policyVersion?`, `locale?`; OpenAPI; unit (verifier giả) và e2e; tài liệu nghiệp vụ, API, ADR 0026.

## Kết quả

Làm theo Kế hoạch trong PR #259.

- `POST /auth/google` nhận `consent?`, `policyVersion?`, `locale?`. Email mới: thiếu đồng ý hoặc sai phiên bản trả `400 consent_required`, không tạo gì; đủ thì tạo Khách hàng `ACTIVE` với `password_hash=null`, `phone=null`, email đã xác thực, đồng ý kênh `SIGNUP`. Không còn mật khẩu ngẫu nhiên hay số điện thoại giả `0000000000`.
- Khách hàng `PENDING`: thiếu bằng chứng trả `400 consent_required` và không đổi gì; đủ thì khoá dòng `users`, liên kết Google, `ACTIVE`, thu hồi Link kích hoạt, ghi đồng ý `ACCOUNT` nếu thiếu, cấp phiên từ bản ghi vừa ghi. Subject khác, nội bộ, `DISABLED`, Google không hợp lệ: `401` chung, luôn trước `consent_required`.
- `AccountRepository`: `createGoogleCustomer`, `linkGoogle`; `EmailTokenRepository.revokeUsable`; cổng đồng ý dùng chung `requireConsentUnlessRecorded` với set-password.
- Tài liệu: OpenAPI, `architecture/03-api.md`, `architecture/modules/auth.md` §5.2, trạng thái ADR 0026. Tài liệu nghiệp vụ (US-502 AC2–AC4, BR-AUTH-11, CMP-01, `07-identity-access.md` §3.2) đã mô tả đúng hành vi đích từ trước nên không sửa.
- Kiểm: unit với verifier Google giả; e2e `auth-google.e2e-spec.ts` và `auth-google-activation.e2e-spec.ts` (tạo đồng thời cùng email, Google chạy đua với Link kích hoạt, Tài khoản bị khoá khi Google chờ khoá dòng). Traceability: US-502 và BR-AUTH-11 `PASS` (phần Đã ẩn danh thuộc 36, phần chuyển dữ liệu cũ thuộc 104). Tên test làm bằng chứng được gắn mã luật theo `testing/strategy.md` §Tên test.
- Lệch so với thứ tự loạt Auth: 98 merge trước 104 theo quyết định ngày 2026-12-10. Khách hàng `ACTIVE` chưa xác thực email (dữ liệu cũ) vẫn nhận `401 Email is not verified` tới khi 104 chuyển họ sang `PENDING`. Chưa có e2e cho Google chạy đồng thời với đổi email hoặc refresh; cả hai dùng chung khoá dòng `users`.
- Số token: không đo được; PR triển khai làm ở phiên khác, phiên đóng Ticket chỉ rebase và đóng.

**Yêu cầu UI cho Storefront** (cùng đợt phát hành theo ADR 0026): nút Google gửi `idToken`, `locale`; khi nhận `400 consent_required` thì hiện nội dung chính sách và checkbox không tick sẵn, rồi gọi lại với `consent=true` và `policyVersion` của nội dung đang hiển thị.
