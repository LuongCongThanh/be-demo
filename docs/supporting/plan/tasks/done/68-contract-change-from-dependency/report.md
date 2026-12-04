# Report: 68 chặn PR nâng dependency làm đổi API Contract

## Đã làm

- Job CI `contract-guard` (`ci.yml`) chạy trên mọi PR:
  - `scripts/dependency-update.mjs` nhận diện PR nâng dependency: tác giả `dependabot[bot]`, branch `dependabot/…`, hoặc tiêu đề `chore(deps)`, `chore(deps-dev)`, `build(deps)` (có `!` cũng tính).
  - PR khác: job xanh ngay, không build, không đổi hành vi hiện tại.
  - PR nâng dependency: `npm ci`, sinh lại contract, cài `oasdiff 1.39.0` (cùng bản và checksum với `openapi-version.yml`), rồi `scripts/check-dependency-contract.sh origin/<base>`: contract khác nhánh đích thì đỏ và ghi `oasdiff breaking` + `changelog` vào step summary.
- Cách xử lý khi đỏ: `docs/agents/dependency-contract-change.md` (ghim lại package gây đổi output, hoặc tách PR contract có chủ đích). `CONTRIBUTING.md` liệt kê job mới.
- Không đổi cách đánh số của ADR 0002 (`openapi-version.yml`, `next-contract-version.sh` giữ nguyên).

## Kiểm tra

- Unit `scripts/dependency-update.spec.ts`: Dependabot theo tác giả và branch; tiêu đề `deps`/`deps-dev`/`!`; PR khác (gồm `chore: update deps notes`, `docs(deps)`) không bị tính. `npm test`: 456 đạt.
- `scripts/check-dependency-contract.sh origin/dev` ở máy: contract giống thì thoát 0; xoá thử header `X-Cart-Session` khỏi `GET /cart` thì thoát 1 và in tóm tắt `oasdiff`.
- `lint`, `typecheck`, `prettier --check`, `agents:check` đạt.

## Còn lại cho người có quyền admin

Đổi branch protection là việc chỉ người làm (ticket flow mục 2). Thêm `contract-guard` vào required check của `dev`:

```bash
gh api -X POST repos/LuongCongThanh/be-demo/branches/dev/protection/required_status_checks/contexts -f 'contexts[]=contract-guard'
```
