---
status: ready-for-agent
pr:
blocked-by: []
---

# Chặn PR nâng dependency làm đổi API Contract ngoài ý muốn

**Blocked by:** —

**What to build:** Một check CI trên PR vào `dev`: khi PR nâng dependency (Dependabot, hoặc tiêu đề `chore(deps)`) làm đổi `docs/openapi/openapi.json`, check fail và chỉ ra diff contract. Người làm tách phần contract sang PR riêng có chủ đích (hoặc giữ output cũ), để Contract Version chỉ đổi khi có người quyết.

**Nguồn:** quyết định của người dùng ngày 2026-12-01 (workspace, map `phase-0-decisions`, ticket 01). PR #174 (nâng nhóm npm minor/patch) sinh lại `openapi.json`: `ProductStatus` và `ProductSort` bị bọc `allOf` kèm `example`/`default`, thêm một `example` mảng. `oasdiff` xếp là Breaking Change nên CI phát hành `openapi-v0.8.0`, dù không operation nào thêm hay bỏ so với `openapi-v0.7.1`. Theo GLOSSARY workspace, Breaking Change là thay đổi có thể làm build CMS/Storefront hỏng hoặc chạy sai; lần này contract đổi mà không ai chủ ý.

Work Item: `P0-CON-BE-GUARD` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Hiện trạng

- `.github/workflows/openapi-version.yml` chạy khi push vào `dev` đổi `openapi.json`, gọi `scripts/next-contract-version.sh` (oasdiff) rồi tự tag và phát hành.
- Job CI `openapi-contract` chỉ kiểm `openapi.json` khớp output sinh từ code, không hỏi thay đổi có chủ ý hay không.
- Dependabot mở PR nhóm `npm-minor-patch`; PR đó có thể đổi output Swagger mà không ai đọc diff contract.

## Phạm vi

- [ ] Check chạy trên mọi PR vào `dev`; với PR nâng dependency có diff `openapi.json`, fail kèm tóm tắt `oasdiff` (breaking / không breaking) trong log hoặc summary.
- [ ] PR không nâng dependency giữ nguyên hành vi hiện tại.
- [ ] Ghi cách xử lý khi check fail vào `docs/agents/` (tách PR contract, hoặc ghim phiên bản gây đổi output).
- [ ] Đưa check vào danh sách required check của nhánh `dev`.
- [ ] Không đổi cách đánh số trong ADR 0002 của workspace.
