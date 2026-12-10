---
status: done
pr: #267
blocked-by: []
---

# Bỏ `policyVersion` khỏi request; Backend ghi phiên bản đang hiệu lực

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Client phải hardcode `policyVersion` để khớp `PRIVACY_POLICY_VERSION`; đổi chính sách cần deploy đồng thời. Quyết định: [ADR 0030](../../../../canonical/adr/0030-backend-records-current-policy-version.md), thay một phần [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md). Chủ dự án duyệt làm ngày 2026-12-10.

**Phạm vi.**

- [x] Bỏ `policyVersion` khỏi `RegisterDto`, `SetPasswordDto`, `GoogleLoginDto`. Gửi trường này trả 400 như mọi field lạ.
- [x] `register`: vẫn bắt `consent=true`, thiếu thì `400 consent_required`, kiểm trước khi phân nhánh email như cũ.
- [x] `set-password` và `google`: nhánh thiếu bằng chứng giữ nguyên thứ tự kiểm và hành vi, chỉ còn điều kiện `consent=true`.
- [x] Ghi Bằng chứng đồng ý với `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi, kênh giữ nguyên (`SIGNUP`, `ACCOUNT`). `PRIVACY_POLICY_VERSION` vẫn bắt buộc lúc khởi động.
- [x] Gỡ `acceptsPolicyVersion` và tham số phiên bản khỏi Port `ConsentEvidence` nếu không còn ai dùng.
- [x] Mô tả OpenAPI của `consent_required` ở ba endpoint bỏ ý "phiên bản không khớp"; sinh lại `docs/openapi/openapi.json`.
- [x] Test: unit và e2e của ba luồng hết gửi `policyVersion`; thêm e2e gửi `policyVersion` nhận 400; kiểm bằng chứng lưu đúng phiên bản cấu hình.
- [x] Đồng bộ tài liệu chuẩn đang nói client gửi hoặc Backend kiểm `policyVersion`: `architecture/modules/auth.md`, `architecture/modules/compliance.md`, `business/06-compliance.md`, `business/07-identity-access.md` (sơ đồ "Đồng ý đúng phiên bản?"), `testing/traceability.md`; dòng `implementation` của ADR 0030; mục Tài liệu API trong `reports/module/2026-12-10-auth-module-report.md` bỏ các đánh dấu "Sẽ bỏ".

**Ngoài phạm vi.** Endpoint trả phiên bản chính sách; thu lại đồng ý khi đổi chính sách.

## Kết quả

- Ba DTO (`register`, `set-password`, `google`) bỏ `policyVersion`; gửi trường này trả 400. E2e mới kiểm cả ba, `set-password` kiểm thêm link không bị dùng.
- `requireConsent` chỉ kiểm `consent=true`; `consentMustBeRecorded` (thay `requireConsentUnlessRecorded`) trả có cần ghi đồng ý hay không. Thứ tự kiểm của ba luồng giữ nguyên.
- Port `ConsentEvidence`, `AdministrationService`, `ConsentService` bỏ `acceptsPolicyVersion`; `recordDataProcessingConsent(userId, channel)` đọc `PRIVACY_POLICY_VERSION` lúc ghi. Kênh `SIGNUP`/`ACCOUNT` không đổi.
- OpenAPI sinh lại; tài liệu chuẩn (auth, compliance, business 06/07, database, configuration, traceability), ADR 0026/0030, Ticket 36/104 và báo cáo Auth 2026-12-10 đã đồng bộ.
- Kiểm: lint, typecheck, 743 unit test, e2e `test/shared/auth` và `admin-staff` (138 test) trên `be_demo_test`.
