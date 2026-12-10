---
status: in-progress
pr:
blocked-by: []
---

# Bỏ `policyVersion` khỏi request; Backend ghi phiên bản đang hiệu lực

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Client phải hardcode `policyVersion` để khớp `PRIVACY_POLICY_VERSION`; đổi chính sách cần deploy đồng thời. Quyết định: [ADR 0030](../../../../canonical/adr/0030-backend-records-current-policy-version.md), thay một phần [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md). Chủ dự án duyệt làm ngày 2026-12-10.

**Phạm vi.**

- [ ] Bỏ `policyVersion` khỏi `RegisterDto`, `SetPasswordDto`, `GoogleLoginDto`. Gửi trường này trả 400 như mọi field lạ.
- [ ] `register`: vẫn bắt `consent=true`, thiếu thì `400 consent_required`, kiểm trước khi phân nhánh email như cũ.
- [ ] `set-password` và `google`: nhánh thiếu bằng chứng giữ nguyên thứ tự kiểm và hành vi, chỉ còn điều kiện `consent=true`.
- [ ] Ghi Bằng chứng đồng ý với `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi, kênh giữ nguyên (`SIGNUP`, `ACCOUNT`). `PRIVACY_POLICY_VERSION` vẫn bắt buộc lúc khởi động.
- [ ] Gỡ `acceptsPolicyVersion` và tham số phiên bản khỏi Port `ConsentEvidence` nếu không còn ai dùng.
- [ ] Mô tả OpenAPI của `consent_required` ở ba endpoint bỏ ý "phiên bản không khớp"; sinh lại `docs/openapi/openapi.json`.
- [ ] Test: unit và e2e của ba luồng hết gửi `policyVersion`; thêm e2e gửi `policyVersion` nhận 400; kiểm bằng chứng lưu đúng phiên bản cấu hình.
- [ ] Đồng bộ tài liệu chuẩn đang nói client gửi hoặc Backend kiểm `policyVersion`: `architecture/modules/auth.md`, `architecture/modules/compliance.md`, `business/06-compliance.md`, `business/07-identity-access.md` (sơ đồ "Đồng ý đúng phiên bản?"), `testing/traceability.md`; dòng `implementation` của ADR 0030; mục Tài liệu API trong `reports/module/2026-12-10-auth-module-report.md` bỏ các đánh dấu "Sẽ bỏ".

**Ngoài phạm vi.** Endpoint trả phiên bản chính sách; thu lại đồng ý khi đổi chính sách.
