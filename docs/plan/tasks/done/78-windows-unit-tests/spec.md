---
status: done
pr: #210
blocked-by: []
---

# `npm test` đạt trên Windows

**Blocked by:** —

**Nguồn:** khi push từ Windows, hook `pre-push` (chạy `npm test`) thất bại, nên mọi push từ Windows phải dùng `--no-verify`. Ngày 2026-12-02, trên `dev`: 43 test thất bại, 416 đạt. CI chạy Linux nên không thấy. Work Item `P0-FND-BE-WIN-TEST` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

**Lỗi 1, 42 test trong `scripts/oxlint-boundaries/boundaries.spec.ts`:** `OXLINT` trỏ tới `node_modules/.bin/oxlint`. Trên Windows đó là shim `oxlint.cmd`; `spawnSync` không có `shell` không chạy được nó, `run.stdout` là `undefined`, rồi `JSON.parse(run.stdout)` ném `SyntaxError: "undefined" is not valid JSON`. Hướng sửa: gọi binary của gói `oxlint` bằng `process.execPath` (hoặc tìm đúng file theo nền tảng), không dùng shim `.bin`; nếu spawn lỗi thì in `run.error` và `run.stderr` thay vì parse `undefined`.

**Lỗi 2, 1 test trong `scripts/hooks/hook-parity.spec.ts`:** "after: edited controller lacks @ApiOperation → remind for every agent" nhận `allow` thay vì `remind`. `.claude/hooks/check-swagger-completeness.sh` (và bản `.codex/hooks/`) coi mọi đường dẫn không bắt đầu bằng `/` là tương đối: `E:/…/widgets.controller.ts` bị ghép thêm `REPO_ROOT`, không tìm thấy file, hook bỏ qua. Hướng sửa: coi `[A-Za-z]:/…` cũng là đường dẫn tuyệt đối; kiểm các hook khác dùng cùng mẫu.

## Tiêu chí nghiệm thu

- [x] `npm test` đạt trên một checkout Windows (Git Bash), không `it.skip` theo nền tảng.
- [x] Hai bản hook ở `.claude/hooks/` và `.codex/hooks/` vẫn giống nhau (hook-parity đạt).
- [x] Push từ Windows không cần `--no-verify`.
- [x] Job CI Windows của ticket [67](../../done/67-agents-check-windows/spec.md) (nếu có) chạy thêm hai spec này, hoặc ghi lý do không chạy.
