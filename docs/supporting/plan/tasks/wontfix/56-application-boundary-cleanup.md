---
status: wontfix
pr:
blocked-by: []
---

# Dọn hai ngoại lệ còn lại của kiến trúc chung

## Yêu cầu

**Quyết định (2026-12-01): không làm trước go-live.** Kế hoạch phát hành của workspace hoãn việc này đến sau khi MVP go-live: đây là nền móng không mở khoá Feature nào (workspace `docs/business-implementation/features.md`, mục "Foundations and the Features they unblock"). Mở lại sau go-live. Nội dung dưới đây giữ lại để tham khảo.

**What to build:** Bật luật lint "tầng `application` không import `storefront/` hay `admin/`" và bỏ chữ ký cũ `AuditLogService.record(tx, entry)`, để ADR 0015 không còn ngoại lệ.

**Blocked by:** —

**Nguồn:** hai follow-up mở khi hoàn tất task 49 (2026-11-30). Trước quyết định hoãn, kế hoạch phát hành xếp việc này vào Phase 1.

### Phạm vi

- [ ] `src/modules/catalog/product/application/product.service.ts` không còn import `StorefrontVariantResponseDto`: service trả kiểu domain, controller storefront map sang DTO.
- [ ] Script sinh luật lint bật luật `application/**` không import `storefront/**` và `admin/**` cho mọi module; `npm run lint` xanh.
- [ ] `AuditLogService` chỉ còn `record(entry)` dùng giao dịch đang mở; mọi nơi gọi `record(tx, entry)` chuyển sang chữ ký mới; xoá `LegacyAuditEntry`.
- [ ] Rule `.claude/rules/module-architecture.md` và tài liệu kiến trúc không còn nhắc hai ngoại lệ này.
- [ ] Hành vi và Swagger không đổi.
