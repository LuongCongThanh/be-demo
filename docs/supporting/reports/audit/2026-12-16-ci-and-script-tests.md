# Tối ưu hook, CI và chất lượng test của `scripts/` — 2026-12-16

> **Tài liệu bổ trợ:** ảnh chụp hiện trạng, không thay quy tắc trong [git-flow](../../../agents/git-flow.md) hoặc [quality-gates](../../../canonical/testing/quality-gates.md).
> Phạm vi: hook Git, `.github/workflows/ci.yml` và test của `scripts/`, nhánh `dev` sau PR #296.

## 1. Kết luận

- `npm run test` giảm từ khoảng 50 giây xuống 4,3 giây vì chỉ còn chạy test của app. Test của `scripts/` chạy riêng bằng `npm run test:scripts`.
- PR chỉ chạy những job CI mà thay đổi có thể ảnh hưởng. PR chỉ sửa tài liệu không còn chạy unit test, e2e và build.
- Test của `scripts/` trước đây bỏ sót nhiều lỗi: chỉ phát hiện 65% lỗi cố ý cài vào. Sau khi bổ sung, con số này là 92%, và 6 script chưa có test nào đã có test.
- Test mới tìm ra 3 bug thật trong script, đã sửa (mục 4).
- Còn 5 việc cần chủ repo quyết định (mục 6). Quan trọng nhất: cấu hình bảo vệ `main` nhiều khả năng đang chặn mọi PR vào `main`.

## 2. Các thay đổi đã merge

| PR   | Nội dung                                                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| #294 | `.gitattributes` giữ LF ở mọi máy. Trước đó Prettier báo sai 782 file trên Windows                                                                  |
| #295 | Tách test app và test tooling; thêm `test:changed` (chỉ test liên quan tới file đã sửa so với `dev`); hook gọi thẳng `node` thay vì qua `npm`/`tsx` |
| #296 | Job `changes` phân loại file của PR rồi tắt job không liên quan; `build` không chờ test; `build` chỉ kiểm image build được, không xuất image        |

Branch protection của `dev` có thêm ba check bắt buộc: `e2e-test`, `pr-policy`, `contract-guard`.

Khi không chắc chắn, CI chạy đủ mọi job: push lên `dev`/`main`, PR chồng lên branch khác, PR sửa chính luật phân loại, hoặc job `changes` lỗi.

### Thời gian trước và sau

Số ở máy đo trên Windows, một máy; số CI lấy từ từng lượt chạy nên dao động theo runner.

| Việc                                         | Trước        | Sau                  |
| -------------------------------------------- | ------------ | -------------------- |
| `npm run test`                               | ~50 giây     | ~4,3 giây            |
| Pre-commit, không có file staged             | ~2,8 giây    | ~1,0 giây            |
| Hook kiểm Swagger sau mỗi lần agent sửa file | 1,64 giây    | 0,53 giây            |
| Job `build`                                  | 70–91 giây   | 31–32 giây           |
| Cả lượt CI khi chạy đủ job                   | 200–245 giây | 144 giây (đo ở #296) |

Với lượt CI chạy đủ job, `e2e-test` (khoảng 140 giây) là phần dài nhất. Muốn nhanh hơn nữa phải tối ưu job này.

Áp luật phân loại lên 40 commit gần nhất của `dev`: 12 commit không cần unit test và e2e, 14 commit không cần build.

### Phát hiện khi review và cách xử lý

- PR chồng có thể bỏ sót check của branch bên dưới: nay chạy đủ job.
- PR sửa luật phân loại có thể tự tắt check của mình: nay chạy đủ job.
- `e2e-test` bị bỏ qua khi job `changes` không trả kết quả: nay vẫn chạy.
- Phần phân loại nằm trong YAML nên không có test: đã chuyển sang `scripts/ci-scope.sh` và có test.
- Tài liệu mô tả sai lệnh test và hook: đã sửa.

## 3. Cách kiểm tra chất lượng test

Test xanh chưa chứng tỏ test bắt được lỗi. Vì vậy đã dùng mutation testing: sửa sai một toán tử hoặc câu lệnh trong script, chạy lại test của script đó, rồi xem test có đỏ không. Mọi thay đổi thử nghiệm nằm trên một bản sao của repo.

| Script                          | Lỗi bị phát hiện, trước | Sau         |
| ------------------------------- | ----------------------- | ----------- |
| `check-secrets.ts`              | 32/52                   | 49/52       |
| `check-swagger-completeness.ts` | 37/83                   | 79/83       |
| `git-policy.mjs`                | 48/65                   | 61/65       |
| `check-pr-policy.ts`            | 18/23                   | 23/23       |
| `check-conventions.ts`          | 30/36                   | 34/36       |
| `e2e-contract-coverage.ts`      | 5/11                    | 10/11       |
| `dependency-update.mjs`         | 3/5                     | 4/5         |
| `category-leaf-audit.ts`        | 9/18                    | 10/18       |
| `hooks/read-tool-command.js`    | 17/17                   | 17/17       |
| `hooks/read-tool-paths.js`      | 10/12                   | 10/12       |
| **Tổng**                        | **209/322**             | **297/322** |

25 lỗi còn lọt:

- 8 lỗi ở câu `select` của `category-leaf-audit.ts`, chỉ lộ khi chạy với DB thật. Script này có e2e test, nhưng lần này không chạy mutation trên e2e.
- 17 lỗi còn lại hầu hết không đổi kết quả khi dùng thật: code phòng thủ không chạy tới, câu hướng dẫn in ra màn hình, trường hợp gọi script theo cách không ai dùng. Viết test cho chúng không tăng độ an toàn.

Công cụ này không đọc được bash. Với các script bash, Postman, đếm token và `check-pr-command.mjs`, đã cài tay 26 lỗi: test bắt được 25. Lỗi còn lại là bỏ `set -euo pipefail` trong `check-dependency-contract.sh`; script vẫn báo đỏ nên kết quả không đổi. 26 lỗi này là mẫu chọn tay, không phủ hết các script đó: review PR #298 còn chỉ ra các cột token ngoài output, dạng khoá EC/OPENSSH, hai phương thức log `verbose`/`fatal` và `POSTMAN_WORKSPACE_ID` chưa được kiểm; nay đã có test.

Chưa đo bằng mutation: `sync-agent-configs.mjs`, `generate-oxlint-boundaries.ts`, `hooks/run-hook.cjs`. Ba file này đã có test từ trước. `write-openapi.ts` không có unit test, chỉ được job `openapi-contract` chạy thật.

## 4. Lỗ hổng và bug đã sửa

Những phần trước đây **không có test**, dù là lớp chặn của CI:

- Phát hiện secret thật (Google, GitHub, AWS, `sk-`, private key) trong `check-secrets.ts`. Xoá hẳn phần này thì test vẫn xanh.
- Exit code của `conventions:check`, `secrets:check`, `swagger:check` và `pr-policy:check`. Nếu script in lỗi nhưng thoát 0, CI vẫn xanh.
- `check-dependency-contract.sh` (check bắt buộc `contract-guard`) và `next-contract-version.sh` (quyết định số Contract Version được phát hành).
- `check-pr-body.sh`, `sync-postman-collection.ts`, `token-usage.ts`, `check-pr-command.mjs`.

Ba bug test mới tìm ra:

| Script                          | Bug                                                                               | Ảnh hưởng                                                             |
| ------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `check-swagger-completeness.ts` | Trên Windows, đường dẫn dùng `\` nên script bỏ qua mọi DTO `create-*`, `update-*` | `swagger:check` ở máy Windows xanh nhưng CI (Linux) có thể đỏ         |
| `check-secrets.ts`              | Không nhận ra private field: `logger.info(this.#password)` lọt qua                | Có thể log mật khẩu mà không bị chặn. Source hiện tại không có ca nào |
| `token-usage.ts`                | Trên Windows, file trong `src/` và `docs/` bị xếp sai loại, code luôn bằng 0      | Báo cáo token trên Windows sai cột `code`                             |

## 5. Kết quả kiểm chứng

- `npm run test:scripts`: 17 file, 447 test, xanh cả hai lượt chạy liên tiếp (trước đó 12 file). `git-policy.test.mjs`: 23 test, đều xanh.
- Typecheck, lint, `conventions:check`, `secrets:check`, `swagger:check`: xanh. Lint còn một cảnh báo có từ trước: biến `CONVERTED` không dùng trong `test/system/auth/legacy-auth-backup-restore.e2e-spec.ts`.
- CI trên `dev` sau khi merge #296: xanh.
- `test:scripts` mất 49–100 giây trên Windows tuỳ tải của máy, vì chạy nhiều tiến trình con. Lệnh này không nằm trong `npm run test`. Vài test từng quá hạn 5 giây khi máy tải nặng, nên project `scripts` nay có hạn 30 giây.

## 6. Việc còn lại, cần chủ repo quyết định

1. **Bảo vệ `main` có tên check sai.** `main` đòi `conventional-title` và `template-sections`, trong khi CI báo tên `pr-title / conventional-title` và `pr-body / template-sections`. GitHub sẽ chờ mãi hai check không tồn tại, nên PR vào `main` nhiều khả năng không merge được. Đề xuất: sửa hai tên này và thêm `e2e-test`, `contract-guard`.
2. **Không thêm `pr-policy` vào `main` lúc này.** Luật R13 từ chối tên branch `dev`, nên mọi PR phát hành `dev` → `main` sẽ đỏ. Cần cho phép riêng trường hợp này trước. [git-flow](../../../agents/git-flow.md) mục 10 đang yêu cầu `pr-policy` trên cả hai nhánh, nên tài liệu và luật R13 mâu thuẫn nhau.
3. **`check-pr-command.mjs` chưa được đăng ký làm hook.** [git-flow](../../../agents/git-flow.md) mục 6 và 7 nói hook này kiểm body PR và hỏi lại trước khi merge, nhưng không cấu hình nào gọi nó. Body của `gh pr create` vẫn được hook `enforce-pr-template.sh` kiểm; phần còn thiếu là `gh pr edit` và câu hỏi trước khi merge. Hiện lệnh merge chỉ được chặn bởi danh sách `ask` trong `.claude/settings.json`. Cần chọn: đăng ký hook, hoặc xoá script và sửa tài liệu.
4. **3 cảnh báo Dependabot đang mở:** `minimatch` (một mức cao, một trung bình) và `semver` (trung bình), đều trong `package-lock.json`.
5. **CI chưa canh hai bug chỉ có trên Windows** (`swagger:check` và đếm token). Job `agent-config-windows` chỉ chạy hai spec, còn trên Linux các test này luôn xanh. Cần thêm `check-swagger-completeness.spec.ts` và `token-usage.spec.ts` vào job đó, trong một PR type `ci` riêng vì PR sửa workflow phải có type này.

Ngoài ra, `check-secrets.ts` chưa nhận một số dạng khoá mới như `github_pat_…`, `sk-proj-…` và `sk_live_…` của Stripe. Nên bổ sung trong một PR riêng.
