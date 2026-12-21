# GitHub Copilot Instructions

This file is a quick-start summary. The linked sources are canonical: when this summary and a source disagree, follow the source and fix this file.

## Repository workflow

- Follow root [`AGENTS.md`](../AGENTS.md) for repository policy and [`docs/agents/execution-workflow.md`](../docs/agents/execution-workflow.md) for analysis, implementation, docs, Git, and GitHub work.
- Use the project skill `delivering-tickets-be-demo` from `.agents/skills/`, the global skills listed in [`docs/agents/global-skills.md`](../docs/agents/global-skills.md), and file-scoped rules from `.github/instructions/`.
- For Copilot-specific behavior, follow [`docs/agents/workflows/copilot.md`](../docs/agents/workflows/copilot.md).
- Read `GLOSSARY.md`, then business rules under `docs/canonical/business/`, architecture under `docs/canonical/architecture/`, ADRs, and conventions in `docs/canonical/conventions/` before changing a domain behavior. Resource-specific implementation status belongs in `docs/canonical/architecture/modules/<module>.md`.
- Before a code review, follow the read-only review policy in [`AGENTS.md`](../AGENTS.md#shared-ai-code-review).
- Repository hooks are registered once in `.claude/settings.json`; do not add `.github/hooks/*.json`.
- Shared agent configuration is mirrored by hand: change every copy of a skill, rule, hook, or MCP server in the same commit ([`AGENTS.md`](../AGENTS.md#agent-configuration-synchronization)).

## Setup and commands

Use Node 24 (`nvm use`; see `.nvmrc`) and npm.

```bash
npm install
cp .env.example .env
docker compose up -d mailpit
npm run db:sync   # migrate deploy + prisma generate + seed; rerun after pulling dev
npm run start:dev
```

PostgreSQL is local in the documented setup, not started by Docker Compose. The app validates required environment variables at startup through `src/config/env.validation.ts`.

| Task                              | Command                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| Build                             | `npm run build`                                                                            |
| Production run                    | `npm run start:prod`                                                                       |
| Unit tests                        | `npm run test`                                                                             |
| Unit tests of changed files       | `npm run test:changed`                                                                     |
| Tooling tests (`scripts/`)        | `npm run test:scripts`                                                                     |
| One unit/e2e-style spec           | `npx vitest run <path/to/file.spec.ts>`                                                    |
| One test by name                  | `npx vitest run <path/to/file.spec.ts> -t "test name"`                                     |
| Watch unit tests                  | `npm run test:watch`                                                                       |
| Coverage                          | `npm run test:cov`                                                                         |
| E2E suite                         | `npm run test:e2e`                                                                         |
| One E2E spec                      | `npx vitest run --config ./vitest.config.e2e.ts test/<audience>/<area>/<file>.e2e-spec.ts` |
| Lint                              | `npm run lint`                                                                             |
| Typecheck                         | `npm run typecheck`                                                                        |
| Format check/write                | `npm run format:check` / `npm run format`                                                  |
| Architecture boundary lint        | `npm run lint:boundaries:check`                                                            |
| Convention/OpenAPI/secrets checks | `npm run conventions:check`, `npm run swagger:check`, `npm run secrets:check`              |
| Prisma Client                     | `npm run prisma:generate`                                                                  |

E2E tests require a running PostgreSQL database and normally use the seeded database; test app overrides throttling, email/image/Google adapters, and uses `test/support/create-test-app.ts`.

## Architecture

- This is a NestJS 12 application using Prisma 7/PostgreSQL, with Redis and Mailpit for local supporting services.
- `src/main.ts` bootstraps `AppModule`; global validation, Swagger, CORS, throttling, exception mapping, request IDs, metrics, health, and middleware are composed in `src/bootstrap/`, `src/app.module.ts`, `src/http/`, and `src/security/`.
- `src/modules/` contains business modules. Implemented modules include `auth`, `user-profile`, `catalog`, `voucher`, `cart`, `inventory`, `checkout`, and `payment`; consult `docs/canonical/architecture/01-system.md` before assuming another module exists.
- Every module uses a Hexagonal/Ports-and-Adapters layout. Domain models and business rules stay in `domain/` (or `models/` in migrated modules); use cases and ports are in `application/` (or `services/`); Prisma/SDK adapters are in `infrastructure/` (or `data/`); HTTP is in `admin/`, `storefront/`, or `presentation/` (`api/` for migrated shared routes).
- Each module owns its tables. Module A imports module B only through `BModule` and B's single public application service. Do not import a feature's internal ports, adapters, DTOs, or services.
- Database access is through Persistence Ports, declared as `abstract class` tokens and bound to Prisma adapters in the owning module. Services must not use `PrismaService` or `#src/generated/**`.
- Cross-module or multi-module writes run through `TransactionRunner.run(...)`. Adapters join the active CLS/Prisma transaction; do not pass `tx` through services/ports or use `@Transactional()`.
- External side effects such as email or uploads must not run inside a transaction; use post-commit behavior or the project's outbox direction.

## Repository conventions

- Internal TypeScript imports use the `#src/*` Node subpath alias and must end in `.js`, including same-directory imports and test imports. Do not use relative imports into `src/` or `@src/*`; do not create barrel `index.ts` files.
- File names use kebab-case and role suffixes such as `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.dto.ts`, `*.guard.ts`, `*.decorator.ts`, `*.strategy.ts`, `*.spec.ts`, and `*.e2e-spec.ts`. Unit specs stay beside their source; E2E specs live in `test/admin/`, `test/storefront/`, `test/shared/`, or `test/system/`.
- Aim for about 150 lines per source file with a 200-line hard limit. Test files are exempt. The architectural boundary and max-line rules are enforced by `npm run lint:boundaries:check`.
- Do not introduce `any`. Use `unknown` plus guards or generics.
- External package imports come before internal `#src/*` imports.
- Domain/application code throws shared business errors from `src/common/errors/`; controllers, guards, and strategies may use NestJS HTTP exceptions. `AllExceptionsFilter` is the one HTTP response mapping and uses `{ statusCode, message, requestId }`.
- Do not log 4xx business responses or repeat logging for 5xx errors. Never log passwords, raw tokens, or authorization headers.
- Environment values are read through `ConfigService`, never direct `process.env` in `src/`. Declare every new variable in `src/config/env.validation.ts` and `.env.example`.
- API contracts require `@ApiOperation`, meaningful `@ApiTags` names registered in `src/common/swagger/api-tags.ts`, DTO `example:` values, and response types that match the Swagger contract. Use `@Authorize(...)` for permissions instead of direct guard imports.
- Pagination shape is `{ data, meta: { page, limit, total, totalPages } }`; stable `orderBy` includes a tie-breaker.
- For behavior changes, add unit coverage for business logic and E2E coverage for public/critical endpoints. Unit tests fake Persistence Ports; E2E tests share `configureApp()` and the real Nest app wiring.
- Prisma multi-file schemas live under `prisma/schema/`; migrations and schema changes must follow `docs/canonical/conventions/prisma-conventions.md` and database ownership in `docs/canonical/architecture/11-database.md`.

## Git and agent configuration

- Full process: [`.claude/rules/git-workflow.md`](../.claude/rules/git-workflow.md) and [`docs/agents/git-flow.md`](../docs/agents/git-flow.md).
- Branch from `dev` as `feature/*`, `fix/*`, `chore/*`, or `docs/*` with kebab-case names. Never commit or push directly to `main`, `master`, or `dev`; submit changes through a Pull Request.
- Use Conventional Commit headers (commit header and PR title at most 90 characters); pick the type from what the net diff changes, for example `docs` when only documentation changes. Repository policy forbids AI attribution in commit/PR metadata.
- Rebase onto `dev` instead of merging; after rebasing a pushed branch use `git push --force-with-lease`, never `--force`.
- Before commit/push/PR work, read `CONTRIBUTING.md` and `.github/pull_request_template.md`.
- PR bodies must follow `.github/pull_request_template.md`; merge feature work into `dev` with Squash and Merge.
