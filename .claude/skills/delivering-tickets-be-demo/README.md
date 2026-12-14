# delivering-tickets

Skill đưa một ticket (Jira, GitHub issue hoặc file markdown) đi hết vòng: spec → plan → code → verify → review → ship → done. Chạy được với Claude Code, Codex và GitHub Copilot. Thuật ngữ: [GLOSSARY.md](GLOSSARY.md). Cách skill vận hành: [SKILL.md](SKILL.md).

## Yêu cầu

- Node.js ≥ 18.17 (các script không cần cài dependency).
- Git.
- Ít nhất một agent có trên `PATH`: `claude`, `codex` hoặc `copilot`.
- `npx` (đi kèm Node) để cài bộ companion skill `mattpocock/skills`.

## Cài nhanh bằng một lệnh

Lệnh này clone skill (lần sau chạy lại thì nó cập nhật), tạo link cho Claude Code và cài companion skill. Chạy xong, khởi động lại phiên agent.

| Phạm vi | Global (mọi project trên máy) | Chỉ project hiện tại (chạy ở thư mục gốc project) |
| --- | --- | --- |
| Skill nằm ở | `~/.agents/skills/delivering-tickets` | `<project>/.agents/skills/delivering-tickets` |
| Link cho Claude Code | `~/.claude/skills/delivering-tickets` | `<project>/.claude/skills/delivering-tickets` |
| Companion skill | cài global (`npx skills add … -g`) | dùng bản global nếu đã có, nếu chưa thì cài vào project |

### macOS / Linux (hoặc Git Bash trên Windows)

```bash
# Global
curl -fsSL https://raw.githubusercontent.com/LuongCongThanh/delivery-ticket/main/install.sh | bash

# Chỉ project hiện tại
curl -fsSL https://raw.githubusercontent.com/LuongCongThanh/delivery-ticket/main/install.sh | bash -s -- --project
```

### Windows (PowerShell)

```powershell
# Global
irm https://raw.githubusercontent.com/LuongCongThanh/delivery-ticket/main/install.ps1 | iex

# Chỉ project hiện tại
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/LuongCongThanh/delivery-ticket/main/install.ps1))) -Project
```

### Khi repo còn private

`raw.githubusercontent.com` chỉ hoạt động với repo public. Với repo private, tải script qua [GitHub CLI](https://cli.github.com/) đã đăng nhập (`gh auth login`, rồi `gh auth setup-git` để `git clone` dùng cùng tài khoản):

```bash
# macOS / Linux: global, thêm "-s -- --project" sau bash để cài cho project
gh api repos/LuongCongThanh/delivery-ticket/contents/install.sh -H "Accept: application/vnd.github.raw" | bash
```

```powershell
# Windows: global
gh api repos/LuongCongThanh/delivery-ticket/contents/install.ps1 -H "Accept: application/vnd.github.raw" | Out-String | iex

# Windows: chỉ project hiện tại
& ([scriptblock]::Create((gh api repos/LuongCongThanh/delivery-ticket/contents/install.ps1 -H "Accept: application/vnd.github.raw" | Out-String))) -Project
```

### Tuỳ chọn

| bash | PowerShell | Tác dụng |
| --- | --- | --- |
| `--project` | `-Project` (hoặc `$env:DT_SCOPE='project'` khi dùng `\| iex`) | chỉ cài cho project |
| `--dir <path>` | `-Dir <path>` | project ở thư mục khác thư mục hiện tại |
| `--dry-run` | `-DryRun` | chỉ clone/cập nhật và in kế hoạch, chưa link, chưa cài |
| `DT_REF=<branch>` | `$env:DT_REF='<branch>'` | cài từ branch hoặc tag khác `main` |
| `DT_REPO=<url>` | `$env:DT_REPO='<url>'` | cài từ fork hoặc mirror |

Khi cài cho project, `.agents/skills/delivering-tickets` là một bản git clone riêng, và `.claude/skills/delivering-tickets` là link. Nếu chưa có trong `.gitignore`, installer sẽ in dòng `NOTE`. Thường nên ignore cả hai đường dẫn này. Chỉ commit chúng khi bạn chủ động muốn vendor skill vào repo.

## Cài global thủ công (từng bước)

Làm theo các bước dưới nếu bạn muốn xem kế hoạch trước khi cho script thay đổi máy.

### 1. Clone vào thư mục skill dùng chung

Codex và Copilot đọc skill ở `~/.agents/skills/`, nên clone thẳng vào đó.

macOS / Linux / Git Bash:

```bash
git clone https://github.com/LuongCongThanh/delivery-ticket.git ~/.agents/skills/delivering-tickets
cd ~/.agents/skills/delivering-tickets
```

PowerShell:

```powershell
git clone https://github.com/LuongCongThanh/delivery-ticket.git "$HOME\.agents\skills\delivering-tickets"
cd "$HOME\.agents\skills\delivering-tickets"
```

Tên thư mục phải là `delivering-tickets` (trùng `name` trong `SKILL.md`).

### 2. Kiểm tra

```bash
node scripts/install.mjs --check
```

Script tìm các agent trên `PATH` rồi in từng dòng:

| Dòng | Nghĩa |
| --- | --- |
| `SKILL OK <agent>` | agent đã thấy skill |
| `SKILL MISSING <agent>` | thiếu link, bước 3 sẽ tạo |
| `SKILL CONFLICT <agent>` | đã có thư mục cùng tên nhưng không phải skill này: dời nó đi rồi chạy lại |
| `COMPANION MISSING …` | thiếu companion skill, bước 3 sẽ cài |
| `DUPLICATE <agent>` | bộ `mattpocock/skills` được cài cả dạng plugin lẫn `npx skills`: bạn tự gỡ bản plugin |

Exit code 1 khi còn thứ gì thiếu.

### 3. Xem kế hoạch rồi áp dụng

```bash
node scripts/install.mjs           # chỉ in: sẽ link gì, sẽ chạy lệnh gì
node scripts/install.mjs --apply   # làm thật
```

`--apply` làm hai việc:

- Với Claude Code: tạo link `~/.claude/skills/delivering-tickets` → thư mục clone (trên Windows là junction, không cần quyền admin).
- Cài hoặc cập nhật companion skill: `npx -y skills add mattpocock/skills -g -a <agent> -y` cho agent còn thiếu, `npx -y skills update` khi đã có.

Khởi động lại phiên agent sau khi cài, vì agent nạp skill lúc bắt đầu phiên.

### 4. Xác nhận

```bash
node scripts/install.mjs --check   # mọi dòng là OK
npm test                           # test của chính skill
```

## Dùng trong một project

Mở agent ở thư mục gốc project rồi gọi skill với ticket:

```text
/delivering-tickets PROJ-260
/delivering-tickets https://github.com/org/repo/issues/45
/delivering-tickets docs/tickets/login.md
```

Hoặc nói tự nhiên: "làm ticket PROJ-260", "làm tiếp #45".

Lần đầu trong một project (chưa có `delivery.config.json`), skill chạy onboarding ([reference/onboarding.md](reference/onboarding.md)): quét project, đề xuất bảng cấu hình, và chỉ ghi file sau khi bạn duyệt. Muốn onboarding lại: thêm `--onboard`.

Các script onboarding có thể chạy tay từ thư mục gốc project (`<skill>` = đường dẫn tới skill, ví dụ `~/.agents/skills/delivering-tickets`):

```bash
node <skill>/scripts/onboard.mjs --scan > .delivery/onboarding-scan.json
node <skill>/scripts/install-hooks.mjs --guards commit-msg,pre-commit,pre-push --agent-hooks claude   # in kế hoạch
node <skill>/scripts/install-hooks.mjs --guards commit-msg,pre-commit,pre-push --agent-hooks claude --write
node <skill>/scripts/onboard.mjs --verify
```

Git hook được copy vào project (mặc định `.delivery/hooks/`) và từ đó thuộc về project; chi tiết ở [hook-templates/HOOKS.md](hook-templates/HOOKS.md).

## Cập nhật

Cách nhanh nhất là chạy lại đúng lệnh cài một dòng. Hoặc làm tay:

```bash
cd ~/.agents/skills/delivering-tickets
git pull
node scripts/install.mjs --companions          # xem companion có gì mới
node scripts/install.mjs --companions --apply  # cập nhật companion
```

Link của Claude Code trỏ vào thư mục clone nên `git pull` là đủ cho skill; không cần link lại.

## Gỡ cài đặt

macOS / Linux / Git Bash:

```bash
rm ~/.claude/skills/delivering-tickets      # chỉ xoá link
rm -rf ~/.agents/skills/delivering-tickets  # xoá skill
```

PowerShell:

```powershell
(Get-Item "$HOME\.claude\skills\delivering-tickets").Delete()   # chỉ xoá junction, không đụng nội dung
Remove-Item -Recurse -Force "$HOME\.agents\skills\delivering-tickets"
```

Nếu đã cài cho một project, xoá `<project>/.claude/skills/delivering-tickets` (link) và `<project>/.agents/skills/delivering-tickets` theo cách tương tự.

Companion skill cài bằng `npx skills` thì gỡ bằng `npx skills remove`. File trong project (`delivery.config.json`, `.delivery/`, hook đã copy) giữ nguyên; xoá tay nếu không dùng nữa.

## Gặp sự cố

- **`AGENTS on this machine: none found on PATH`**: chưa có `claude`, `codex` hay `copilot` trên `PATH`. Cài agent hoặc thêm vào `PATH`, rồi chạy lại.
- **Agent không thấy skill**: chạy `--check`; nếu đã `OK` thì khởi động lại phiên agent.
- **`SKILL CONFLICT`**: `~/.claude/skills/delivering-tickets` hoặc `~/.agents/skills/delivering-tickets` đã có thứ khác. Đổi tên nó rồi chạy lại `--apply`.
- **Thử cài vào một home khác** (không đụng máy thật): đặt biến môi trường `DT_HOME=<thư mục>` trước khi chạy `install.mjs`.
