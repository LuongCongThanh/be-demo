# be-demo — Ecommerce backend (NestJS + Prisma)

Backend cho cửa hàng thời trang bán online tại Việt Nam, phục vụ Storefront (Người mua) và Back-office (Quản lý shop, Admin).

**Stack:** Node 24 · NestJS 12 · Prisma 7 · PostgreSQL 17+ · Vitest · oxlint · Docker · GitHub Actions

## Tính năng

**Đã có** (mỗi dòng một module trong `src/modules/`):

| Module           | Việc                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------- |
| `auth`           | Đăng ký, đăng nhập (mật khẩu, Google), refresh token, `/me`, đổi và đặt mật khẩu      |
| `user-profile`   | Hồ sơ Khách hàng, địa chỉ, mời Quản lý shop qua email, khoá/mở Tài khoản Quản lý shop |
| `administration` | Bằng chứng đồng ý chính sách quyền riêng tư (compliance)                              |
| `catalog`        | Danh mục (cây, bản dịch, ảnh), Sản phẩm, Biến thể, kích cỡ/màu, giá khuyến mãi        |
| `inventory`      | Tồn kho theo Biến thể, điều chỉnh và kiểm kê tồn kho ở Back-office                    |
| `cart`           | Giỏ hàng của Storefront                                                               |
| `voucher`        | Voucher: quản lý ở Back-office, áp vào đơn                                            |
| `checkout`       | Báo giá đơn và đặt đơn COD                                                            |
| `payment`        | Adapter VNPay và MoMo ở tầng service; chưa có route HTTP                              |
| `fulfillment`    | Danh mục tỉnh/thành và phường/xã để chọn địa chỉ giao hàng                            |

**Dự kiến** (chưa có code hoặc chưa mở route): Thanh toán online (VNPay, MoMo, IPN), Vận chuyển (GHN), Đổi trả & Hoàn tiền, Redis cho queue/cache.

Phạm vi nghiệp vụ đầy đủ: [`docs/canonical/business/01-vision-scope.md`](docs/canonical/business/01-vision-scope.md). Cấu trúc bên trong từng module: [`docs/canonical/architecture/01-system.md`](docs/canonical/architecture/01-system.md).

## Bắt đầu nhanh

Cần có: Node 24 (`.nvmrc`), PostgreSQL 17 trở lên cài trên máy (CI chạy 17; máy local có thể dùng 18), Docker.

```bash
nvm use                      # Node theo .nvmrc
npm install                  # cài dependency + git hooks (husky)
cp .env.example .env         # điền giá trị (xem bảng bên dưới); DATABASE_URL trỏ PostgreSQL cài trên máy
docker compose up -d redis mailpit # Redis cho rate limit, SMTP giả để xem email ở máy
npm run db:sync              # migrate deploy + prisma generate + seed
npm run start:dev
```

Sau mỗi lần pull `dev`, chạy lại `npm run db:sync` để DB local khớp migration và seed mới. Lệnh chạy lại an toàn. Admin dev dùng chung mọi máy là `thanh.luong.admin@yopmail.com` / `Thanh@123456789` (lấy từ `.env.example`). Máy đã có Admin khác email thì seed chuyển Admin đó sang email và mật khẩu này ([ADR 0031](docs/canonical/adr/0031-dev-seed-moves-admin-to-bootstrap-email.md)).

- API: <http://localhost:8080/api>
- Swagger: <http://localhost:8080/docs> (spec JSON: `/docs-json`; tắt mặc định khi `NODE_ENV=production`)
- Metrics: <http://localhost:8080/metrics>
- Mailpit (xem email): <http://localhost:8025>

PostgreSQL không chạy trong Docker. Docker Compose có Redis và Mailpit. Redis giữ bộ đếm rate limit nên cần chạy cho cả app và e2e: `docker compose up -d redis`. Thiếu Redis thì app vẫn khởi động nhưng route Auth trả `503`.

Chạy e2e cần DB riêng `be_demo_test` và file `.env.test`: xem [Chạy ở máy](docs/canonical/testing/strategy.md#chạy-ở-máy).

### Biến môi trường

| Biến                                                                       | Bắt buộc | Ghi chú                                                       |
| -------------------------------------------------------------------------- | -------- | ------------------------------------------------------------- |
| `DATABASE_URL`                                                             | ✓        | PostgreSQL connection string                                  |
| `JWT_ACCESS_SECRET`                                                        | ✓        | ≥ 32 ký tự                                                    |
| `PII_HMAC_SECRET`                                                          | ✓        | ≥ 32 ký tự, khoá HMAC số điện thoại trong lịch sử truy cập    |
| `REDIS_URL`                                                                | ✓        | Redis cho bộ đếm rate limit                                   |
| `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`                        | ✓        | Admin khi seed; dev dùng giá trị chung trong `.env.example`   |
| `PRIVACY_POLICY_VERSION`                                                   | ✓        | Phiên bản chính sách quyền riêng tư ghi vào Bằng chứng đồng ý |
| `PORT`, `JWT_ACCESS_TTL`, `REFRESH_TOKEN_TTL`, `REFRESH_TOKEN_COOKIE_NAME` |          | Có giá trị mặc định (`PORT` = 8080)                           |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`            |          | Gửi email; để trống thì chỉ ghi log                           |
| `FRONTEND_URL`, `CMS_URL`                                                  |          | CORS và gốc link trong email (Storefront, Back-office)        |
| `GOOGLE_CLIENT_ID`                                                         |          | Đăng nhập Google                                              |
| `VNPAY_*`, `MOMO_*`, `PUBLIC_API_URL`                                      |          | Cổng thanh toán                                               |
| `POSTMAN_API_KEY`, `POSTMAN_COLLECTION_ID`                                 |          | Chỉ cho `npm run postman:sync`                                |

Bảng trên chỉ gồm biến hay dùng. Đủ mọi biến (Swagger, Cloudinary, mặc định, cách kiểm) và các biến có trong `.env.example` nhưng app không đọc (`S3_*`, `GHN_*`): [docs/canonical/architecture/12-configuration.md](docs/canonical/architecture/12-configuration.md).

Ứng dụng validate env lúc khởi động và dừng ngay nếu thiếu biến bắt buộc (`src/config/env.validation.ts`).

## Lệnh thường dùng

| Lệnh                                   | Việc                                                |
| -------------------------------------- | --------------------------------------------------- |
| `npm run start:dev`                    | Chạy dev, tự reload                                 |
| `npm run build` / `npm run start:prod` | Build và chạy bản production                        |
| `npm run test` / `npm run test:cov`    | Unit test của app / kèm coverage (ngưỡng 50%)       |
| `npm run test:changed`                 | Chỉ unit test liên quan tới file đã đổi             |
| `npm run test:scripts`                 | Test của tooling trong `scripts/`                   |
| `npm run test:e2e`                     | E2E, cần Postgres đã seed; CI chạy khi PR đụng code |
| `npm run db:sync`                      | Migrate deploy, generate, seed                      |
| `npm run db:seed`                      | Chỉ seed dữ liệu                                    |
| `npm run prisma:generate`              | Sinh Prisma Client vào `src/generated/`             |
| `npm run openapi:write`                | Build rồi ghi spec ra `docs/openapi/openapi.json`   |
| `npm run postman:sync`                 | Đồng bộ Swagger sang Postman                        |

### Kiểm chất lượng

CI chạy các lệnh này; chạy ở máy trước khi push để bắt lỗi sớm. Git hook chỉ chạy một phần (lint và format trên file đã stage, typecheck, unit test).

| Lệnh                            | Việc                                                       |
| ------------------------------- | ---------------------------------------------------------- |
| `npm run lint`                  | oxlint                                                     |
| `npm run typecheck`             | `tsc --noEmit`                                             |
| `npm run format:check`          | Prettier                                                   |
| `npm run lint:boundaries:check` | Kiểm luật ranh giới import giữa các module đã sinh có khớp |
| `npm run conventions:check`     | Kiểm convention của code                                   |
| `npm run swagger:check`         | Kiểm endpoint có đủ mô tả Swagger                          |
| `npm run secrets:check`         | Tìm secret lỡ đưa vào repo                                 |

Lệnh đồng bộ cấu hình agent (`agents:*`): xem [`AGENTS.md`](AGENTS.md).

## Build image Docker

```bash
docker build -t be-demo .
docker run --rm -p 8080:8080 --env-file .env be-demo
```

Image chạy `node dist/main.js` trên Node 24 Alpine. Trong container, `localhost` là chính container: `DATABASE_URL` phải trỏ tới host mà container thấy được (ví dụ `host.docker.internal`).

## Cấu trúc thư mục

```text
be-demo/
├── .claude/               # cấu hình Claude Code: rules, hooks, commands, skills
├── .github/
│   ├── workflows/         # ci.yml (lint, typecheck, unit test, openapi, docs-links, build); openapi-*; pr-title*, pr-body*, pr-metadata
│   ├── pull_request_template.md
│   └── CODEOWNERS
├── .husky/                # pre-commit, commit-msg, pre-push
├── docs/                  # tài liệu dự án — bắt đầu từ docs/README.md
│   ├── canonical/         # nguồn chuẩn: business, architecture, adr, conventions, testing
│   ├── supporting/        # guides, plan, reports, research, archive
│   ├── agents/            # quy trình cho agent: git flow, ticket, code review
│   └── openapi/           # openapi.json (contract API)
├── prisma/
│   ├── schema/            # schema Prisma tách nhiều file
│   ├── migrations/
│   └── seed.ts
├── scripts/               # script kiểm chất lượng, sinh OpenAPI, đồng bộ Postman, git policy
├── src/
│   ├── bootstrap/         # cấu hình app, Swagger
│   ├── config/            # validate biến môi trường
│   ├── common/, security/, http/   # dùng chung: validation, guard, filter, middleware
│   ├── infrastructure/    # database, mail, storage, audit, idempotency, observability
│   ├── composition/       # module ghép nối giữa các module
│   ├── modules/           # các module nghiệp vụ (bảng Tính năng ở trên)
│   └── generated/         # Prisma Client (sinh tự động, không sửa tay)
├── test/                  # e2e (*.e2e-spec.ts) và test/support
├── GLOSSARY.md            # thuật ngữ domain chuẩn
├── AGENTS.md, CLAUDE.md   # hướng dẫn cho agent
├── CONTRIBUTING.md, SECURITY.md
├── docker-compose.yml     # Redis, Mailpit
├── Dockerfile
└── prisma7.config.ts
```

Cấu trúc chi tiết bên trong `src/` (hiện tại và mục tiêu): [`docs/canonical/architecture/01-system.md` §9](docs/canonical/architecture/01-system.md#9-cấu-trúc-thư-mục).

## Tài liệu

Mục lục ở [`docs/README.md`](docs/README.md). Thứ tự đọc: [`docs/canonical/business/`](docs/canonical/business/) (nghiệp vụ, nguồn ưu tiên) → [`GLOSSARY.md`](GLOSSARY.md) → [`docs/canonical/architecture/`](docs/canonical/architecture/) → [`docs/canonical/adr/`](docs/canonical/adr/) → [`docs/canonical/conventions/`](docs/canonical/conventions/) → [`docs/canonical/testing/`](docs/canonical/testing/).

Contract API: [`docs/openapi/openapi.json`](docs/openapi/openapi.json), hoặc Swagger khi app đang chạy.

## Quy trình đóng góp

- Branch tách từ `dev`: `feature/*`, `fix/*`, `chore/*`, `docs/*` (kebab-case, số task đứng đầu nếu có). Không push thẳng lên `main`/`dev`.
- Commit và tiêu đề PR theo Conventional Commits, không có AI attribution.
- Hook local: `pre-commit` (lint-staged) → `commit-msg` (commitlint) → `pre-push` (kiểm tra branch, typecheck).
- Rebase lên `dev` trước khi mở PR. PR vào `dev` dùng Squash and Merge; `dev` → `main` dùng Merge Commit.
- Báo lỗ hổng bảo mật: [`SECURITY.md`](SECURITY.md).

Chi tiết: [`CONTRIBUTING.md`](CONTRIBUTING.md).
