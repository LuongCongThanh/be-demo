# Retro queue

## 118-category-tree-leaf-only (2026-12-14, full, 2 slices)

- `format:check` (`prettier --check .`) went red twice: Windows `core.autocrlf=true` gives CRLF working copies, and `.delivery/` was not prettier-ignored, so source snapshots (sha-pinned) and capped docs failed it; Prettier table padding then pushed spec/plan over the 8 KB cap.
- Fix: onboarding adds `.delivery/` to `.prettierignore` and notes that local `format:check` is CRLF-noisy on Windows; never run `prettier --write` on ticket docs.
- `collect-evidence.mjs` reads only Playwright JSON with the TC id at the start of the title; this Vitest project needed a converter, and the project rule "test title starts with the rule code (BR-…)" conflicts with it. Fix: accept Vitest JSON and a `[TC-…]` anywhere in the title.
- First commit failed commitlint `body-max-line-length` 100; then lint-staged could not restore the EOL-only unstaged `oxlint.json`. Fix: wrap `commit-msg.txt` at 100 and leave no unstaged files before committing.
