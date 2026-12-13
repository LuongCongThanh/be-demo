---
status: accepted
date: 2026-12-09
implementation: partial
supersedes: []
superseded-by: [0028, 0030]
---

# Bảo toàn mật khẩu cũ, bổ sung bằng chứng đồng ý khi kích hoạt và phát hành Auth cùng hai giao diện

## Bối cảnh

Rà soát Auth theo ADR 0022 phát hiện migration định xoá mật khẩu Google bằng dấu hiệu không đủ tin cậy: `google_subject`, số điện thoại giả và timestamp. Khách Google có thể đã đặt mật khẩu thật qua quên mật khẩu. Khách hàng cũ chưa xác thực cũng chưa có bằng chứng đồng ý, nhưng có thể kích hoạt bằng link/Google mà chưa bổ sung bằng chứng. Ticket 96 gom cơ chế token, đăng ký, consent và chuyển dữ liệu.

Người dùng xác nhận hai vòng quyết định ngày 2026-12-09: giữ mật khẩu chưa đủ bằng chứng để xoá; thu đồng ý thiếu khi kích hoạt lại; tách Ticket 96; thu trên trang đặt mật khẩu sau khi kiểm link hoặc sau khi xác minh Google; gửi/kiểm phiên bản chính sách; chỉ triển khai khi Backend và hai giao diện cùng sẵn sàng.

## Quyết định

- Không suy đoán mật khẩu Google cũ là hash ngẫu nhiên để xoá. Giữ dữ liệu khi không chứng minh được nguồn gốc. Vẫn xoá mật khẩu của Khách hàng chưa xác thực email khi chuyển sang Chờ kích hoạt theo luồng đã có ở Ticket 96 cũ, tránh mật khẩu do người khác đăng ký trước. Bước đó không đổi Tài khoản nội bộ hoặc bị Vô hiệu hoá.
- Khách hàng Chờ kích hoạt thiếu Bằng chứng đồng ý phải bổ sung trước khi kích hoạt/cấp phiên. Với email, kiểm link hợp lệ trước; với Google, xác minh danh tính và điều kiện Tài khoản trước. Đăng ký lại/gửi lại link của Tài khoản đã có không tạo bằng chứng thay chủ Tài khoản.
- _Thay bởi [ADR 0030](./0030-backend-records-current-policy-version.md): client không gửi `policyVersion`, Backend ghi phiên bản đang hiệu lực._ Form gửi `policyVersion` đúng nội dung đã hiển thị. Backend kiểm phiên bản được chấp nhận và lưu nguyên phiên bản đó cùng thời điểm/kênh/Tài khoản. Không gán phiên bản hiện tại cho một lần đồng ý không xảy ra. Không ép mọi Tài khoản Hoạt động thu lại đồng ý trong phạm vi này.
- Bằng chứng hợp lệ cho luồng này là dòng `data_processing`, `granted=true`, gắn đúng Tài khoản, có phiên bản/thời điểm/kênh được thu theo hợp đồng. Xét quyết định đồng ý còn hiệu lực, không lấy dòng đã rút đồng ý về sau. Bằng chứng đã có không tự mất hiệu lực khi cấu hình phiên bản mới đổi; quy trình thu lại đồng ý do đổi chính sách nằm ngoài đợt này.
- `consents` vẫn do `compliance` trong `administration` sở hữu. Ticket 103 làm phần đọc/ghi đồng ý trước 36. Auth gọi qua Port; adapter do `compliance` sở hữu, composition root ghép nối; ghi đồng ý và kích hoạt cùng transaction. Đây là ngoại lệ có giới hạn với quy tắc không phụ thuộc `administration` trong giao dịch: chỉ interface bằng chứng đồng ý, không import ngược module hoặc chuyển quyền ghi bảng sang Auth; không mở quyền gọi settings/reporting/erasure.
- Tách 96 (token/đặt mật khẩu chung), 103 (đăng ký–kích hoạt–đồng ý), 104 (dữ liệu cũ). Mỗi PR kiểm thử riêng. PR trung gian chưa triển khai giữ handler/bảng cũ tới khi 103 thay hết; bản triển khai cuối không giữ route cũ song song, phù hợp thiết kế đích.
- Merge source/Contract Version riêng từng PR; triển khai đợt Auth phá tương thích khi Backend, CMS và Storefront cùng sẵn sàng. Kiểm phiên bản chính sách, UI `consent_required`, path email, Contract Version; dừng phục vụ Auth cũ trong lúc áp dụng migration/chuyển ứng dụng. Không tự chạy migration/deploy sau mỗi lần merge trong loạt này. _Phần phát hành cùng CMS và Storefront thay bởi [ADR 0028](./0028-standalone-repository.md): client tự pin Contract Version._

## Các phương án đã cân nhắc

- Xoá mật khẩu theo dấu hiệu Google/timestamp: loại vì có nguy cơ mất phương thức đăng nhập hợp lệ.
- Giả lập đồng ý cho dữ liệu cũ hoặc nhận từ người chỉ nhập email: loại vì thiếu hành động của chủ Tài khoản đã chứng minh quyền truy cập.
- Backend lưu phiên bản mới nhất dù UI hiển thị bản khác: loại vì bằng chứng không mô tả đúng nội dung đã được chấp thuận.
- Triển khai từng PR breaking sau merge: loại vì CMS/Storefront có thể còn dùng route/body/header cũ. Chấp nhận phối hợp và cửa sổ chuyển đổi để giữ một bộ API đích.

## Hệ quả

- Google cũ không rõ nguồn gốc hash có thể vẫn có `hasPassword=true`; cờ chỉ nói có hash lưu. Khách không biết mật khẩu dùng quên mật khẩu; Google mới không có hash giả.
- _Phần `policyVersion` thay bởi [ADR 0030](./0030-backend-records-current-policy-version.md): client chỉ gửi `consent`._ `set-password` có `consent?`/`policyVersion?`; đăng ký và Google thêm phiên bản chính sách. Thiếu đồng ý/phiên bản không khớp sau kiểm danh tính dùng `400 consent_required`, không dùng token/cấp phiên; link sai vẫn `invalid_link`, lỗi chống dò không có `code`. Cả `invalid_link` và `consent_required` dùng `InvalidInputError (400)` theo ADR 0025; không thay quyết định HTTP status đó.
- Quan hệ với [ADR 0023](./0023-split-identity-into-auth-and-user-profile.md): không thay quyết định nào của ADR 0023 (`supersedes: []`). Chiều `user-profile → auth` và `AuthService` là class công khai duy nhất của `auth` giữ nguyên. Điểm mới là `auth` có thêm một phụ thuộc ra ngoài: Port bằng chứng đồng ý do `auth` khai báo, adapter thuộc `compliance`, ghép tại composition root; `auth` không import module của `compliance`. Đây là ngoại lệ ghi ở [01-system.md §8](../architecture/01-system.md#8-quy-tắc-phụ-thuộc), không phải ngoại lệ với ADR 0023.
- Khi triển khai phải đồng bộ ticket frontend tương ứng; đợt rà soát Backend không tự sửa repo CMS/Storefront.

## Trạng thái triển khai

Ticket 96 đã chuẩn bị nền: `users.password_hash`/`phone` nullable, `UserStatus.PENDING`, `auth_email_tokens` và `POST /auth/set-password`. Ticket 103 đã có bảng `consents` (chỉ thêm), `PRIVACY_POLICY_VERSION`, Port `ConsentEvidence` của `auth` ghép với `AdministrationService` ở `src/composition/consent-evidence.module.ts` (không module nào import module kia), đăng ký có `consent`/`policyVersion`, và nhánh `consent_required` của `set-password` ghi đồng ý `ACCOUNT` trong cùng giao dịch; hai bảng token cũ và ba route cũ đã gỡ. Ticket 98 thêm `consent`/`policyVersion`/`locale` cho `POST /auth/google`: tạo Khách hàng mới ghi đồng ý `SIGNUP`, kích hoạt `PENDING` thiếu bằng chứng ghi `ACCOUNT`, thu hồi Link kích hoạt, không tạo mật khẩu ngẫu nhiên hay số điện thoại giả. Ticket 104 có migration chuyển Khách hàng `ACTIVE` chưa xác thực sang `PENDING` (giữ mọi mật khẩu Google) và script kiểm kê, chưa áp dụng trên môi trường thật. Chưa có: Storefront gửi đồng ý khi đăng nhập Google, đợt phát hành phối hợp với CMS/Storefront. Ticket: [96](../../supporting/plan/tasks/done/96-shared-email-tokens-and-set-password.md), [103](../../supporting/plan/tasks/done/103-signup-activation-and-consent.md), [104](../../supporting/plan/tasks/todo/104-legacy-auth-data-conversion.md), [98](../../supporting/plan/tasks/done/98-google-login-links-pending-account.md). Kế hoạch phát hành ở [README](../../supporting/plan/README.md#thứ-tự-thực-hiện); fixture, phiên và kiểm thử đồng thời được theo dõi ở 94, 96–101.
