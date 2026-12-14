# 119-migrate-all-modules-to-plain-layout: Chuyển mọi module còn lại sang bố cục thư mục của auth trong một lần — Spec

| | |
| --- | --- |
| Ticket | [119-migrate-all-modules-to-plain-layout](../../../docs/supporting/plan/tasks/todo/119-migrate-all-modules-to-plain-layout.md) |
| Linked docs | ADR 0024, ADR 0029 (Ticket này sửa chúng, nên không chụp làm nguồn) |
| API contract | `docs/openapi/openapi.json` (không được đổi) |
| External status | — |

## 1. What the ticket does

Dời mọi file của 7 module còn tên cũ (`inventory`, `voucher`, `cart`, `checkout`, `user-profile`, `payment`, `catalog` gốc + 4 feature) sang tên mới của ADR 0024/0029 trong một commit, chỉ đổi đường dẫn và import. Sau đó gỡ bộ tên cũ khỏi lint generator, cho lint báo lỗi khi có thư mục tên cũ, và cập nhật tài liệu. Không đổi hành vi, API, DB hay OpenAPI. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Không còn `application/`, `domain/`, `infrastructure/`, `presentation/` dưới `src/modules/`; cây khớp mục Cây thư mục | local | — | `git mv` theo cây của Ticket, sửa import trong `src/`, `test/`, `scripts/` | 7 module | — |
| AC02 | Mọi `*.decorator.ts` trong `decorators/`, `*.mapper.ts` trong `mappers/`, fake test trong `<module>/testing/` hoặc `<feature>/testing/` | local | — | Dời 2 decorator, 2 mapper của product, 3 file testing | cart, product-option, product, user-profile, category | — |
| AC03 | `payment/data/` chia `prisma/` + `gateways/{momo,vnpay}/`; `category/data/` chia `prisma/` + `translation/`; `category/models/` hết `models/`, `errors/`, `localization/` lồng | local | — | Dời theo cây | payment, catalog/category | — |
| AC04 | Lint generator không còn tên cũ, báo lỗi khi có thư mục tên cũ | local | — | Bỏ `LEGACY_LAYERS`, `listPlainLayout`, `plainLayout`; thêm kiểm thư mục cũ; sinh lại `oxlint.json`; sửa + thêm probe | `scripts/generate-oxlint-boundaries.ts`, `scripts/oxlint-boundaries/` | — |
| AC05 | Mọi lệnh ở mục Kiểm tra đạt; số test không đổi; OpenAPI không đổi | local | — | typecheck, build, lint, lint:boundaries:check, test (so số test với HEAD), test:e2e trên `be_demo_test`, openapi diff | toàn repo | — |
| AC06 | Tài liệu bước 4 đã cập nhật; grep đường dẫn cũ trong `docs .claude .github AGENTS.md` chỉ còn ở thư mục lịch sử | local | — | Sửa conventions, rule (+ `agents:sync`), kiến trúc, testing, guide, Ticket 55/88, ADR 0015/0024/0029 | docs | — |

To code: AC01–AC06. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| — | không đổi | OpenAPI phải giữ nguyên byte (`openapi:write` + `git diff --exit-code`) | AC05 |

New errors to handle: —.

## 4. Screens / modules

- **File để dời:** khớp danh sách hiện có (đã đối chiếu `find` ngày 2026-12-14): inventory 6, voucher 8, cart 8 (+1 decorator), checkout 13, user-profile 22, payment 19, catalog gốc 4, product-option 9 (+1 decorator), pricing 8, product 25, category 36.
- **Ngoài `src/modules/` import đường dẫn cũ:** đúng 6 file Ticket liệt kê (5 file `test/`, `scripts/oxlint-boundaries/boundaries.spec.ts`).
- **Ngoài phạm vi Ticket liệt kê:** `vitest.config.ts` ngưỡng coverage theo `src/modules/**/domain/**`, `**/application/**` (Q1).
- **Tài liệu có đường dẫn cũ (grep):** 9 file, gồm `architecture/modules/ordering.md` (thuộc `modules/*.md` của bước 4).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Ngưỡng coverage trong `vitest.config.ts` dùng glob `domain/**`, `application/**` sẽ không khớp gì sau khi dời | đổi sang `models/**`, `services/**` / giữ / bỏ | Đổi sang `models/**`, `services/**` để giữ ý định ngưỡng | Đổi sang models/**, services/** | user G1, 2026-12-14 | no |
| Q2 | — | Nhánh và loại commit | giữ `docs/119-…` / nhánh mới | Giữ nhánh hiện tại; commit type `refactor` | Giữ `docs/119-module-layout-migration-plan` | user, 2026-12-14 | no |
| Q3 | — | 3 file chưa commit (ADR 0024, 0029, file Ticket) | thuộc Ticket / giữ riêng | Thuộc Ticket 119, vào cùng commit | Thuộc Ticket 119 | user, 2026-12-14 | no |
| Q4 | AC04 | Bước kiểm thư mục tên cũ chạy ở đâu | chỉ `--check` / cả khi sinh | Cả hai: generator báo lỗi, `--check` thoát mã ≠ 0 | Cả hai: generator báo lỗi, --check thoát mã ≠ 0 | default: Ticket bước 3; G1 2026-12-14 | no |
| Q5 | AC04 | Spec service dời vào services/ import adapter data/, src/infrastructure, Prisma generated: luật 2 chặn | nới cho *.spec.ts / đổi spec | Override services/**/*.spec.ts: bỏ cấm adapter + generated, giữ cấm PrismaService, nestjs-cls | Nới cho services/**/*.spec.ts | default: Ticket quyết định 7 | no |
| Q6 | AC06 | 7 tài liệu chuẩn ngoài bước 4 còn nhắc tên thư mục cũ dạng chung (không phải đường dẫn) | sửa / để | Sửa: sau Ticket tên cũ không còn trong code | Sửa, thêm vào plan | default: Ticket quyết định 8 | no |
| Q7 | AC01 | conventions R7: services/contracts/payment-gateway.client.ts thiếu hậu tố (.repository/.verifier/.port) | đổi tên file / nới R7 | Đổi thành payment-gateway.port.ts, giữ class | Đổi tên file, giữ class PaymentGatewayClient | user, 2026-12-14 | no |
| Q8 | AC06 | CI docs-links: 14 link trong tasks/done/17 và reports/2026-12-12 trỏ file đã dời | sửa đích link / loại khỏi lychee / bỏ link | Chỉ sửa đích link, giữ chữ | Chỉ sửa đích link | user, 2026-12-15 | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: full — xem plan.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
