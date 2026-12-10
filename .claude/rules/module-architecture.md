---
paths:
  - 'src/modules/**/*.ts'
  - 'src/infrastructure/**/*.port.ts'
---

# Module architecture (condensed — canonical standard: docs/canonical/conventions/module-architecture-conventions.md; code quality: docs/canonical/conventions/code-quality-conventions.md; decision: docs/canonical/adr/0015-one-layered-architecture-for-every-module.md)

**Kiểm bằng:** oxlint boundary rules (`npm run lint:boundaries:check`) và `scripts/oxlint-boundaries/boundaries.spec.ts`.

Every module in `src/modules` uses one Hexagonal architecture. No module is exempt. This file is the short form for agents; when it and the convention documents differ, the convention documents win, so fix this file.

## Folder layout (create a folder only when it has a file)

- `domain/`: pure business rules, constants, and Domain Models declared as plain `type`/`interface` (no classes with behavior, no NestJS, no Prisma).
- `application/`: services/use cases and `ports/`. Do not repeat `application/` inside surface folders.
- `infrastructure/`: Prisma adapters (`prisma-<name>.repository.ts`) and other technology adapters.
- `presentation/`: HTTP pieces used by both surfaces (strategy, interceptor, guard, a DTO whose meaning is identical for both), including `controllers/` and `dto/` of routes shared by both surfaces such as `/auth/*` (ADR 0023).
- `admin/` (the Back-office surface, not the Admin role) and `storefront/`: only `controllers/`, `dto/`, `mappers/`, and surface-specific guards.
- `<module>.module.ts`. A multi-feature module (`catalog`) repeats the layout inside each feature. Only Category splits Core/Admin/Storefront Nest modules.
- ADR 0024 renames the layer folders, one module at a time when a feature touches it (done: `auth`): `presentation/` → `api/`, `application/` → `services/`, `application/ports/` → `services/contracts/`, `domain/` → `models/`, `infrastructure/` → `data/`. Every rule in this file applies to the new names. A module with `services/` is migrated; use the new names there and when you migrate a module.
- In a migrated module: keep `services/` flat up to 8 services, else group by use case (`services/login/`), with shared files, `<module>.service.ts` and `contracts/` at the `services/` root; per ADR 0029, put every `*.util.ts` in one `utils/` folder at the module root (it never imports the module's own `api/`, `admin/`, `storefront/` or `data/`) and other helper kinds in a plural folder inside the layer that uses them (`api/decorators/`, `admin/mappers/`), created from the first file; split `data/` by technology (`data/prisma/`, `data/google/`) once it uses two or more; never nest `models/models/`; DB-backed tests are integration tests in `test/` as `*.e2e-spec.ts` (never next to the service: `npm test` runs every `*.spec.ts` without a DB).

## Ports and DI

- Services never use `PrismaService` or `#src/generated/**`. All database access goes through a Persistence Port; by default one port per feature, split only when a port serves unrelated use-case groups.
- Declare a port as an `abstract class` used as both type and DI token: `constructor(private readonly carts: CartRepository) {}`, bound with `{ provide: CartRepository, useExisting: PrismaCartRepository }` in the module. Do not add `Symbol` tokens or `@Inject(TOKEN)`.
- Ports never expose Prisma types; adapters map Prisma records to Domain Models.
- Mail, Storage, AuditLog, and Idempotency use one shared port next to their code in `src/infrastructure/` (`*.port.ts`); modules do not wrap them again. I/O owned by one module (for example Google `OAuth2Client`) gets a port in that module's `application/ports/`. Pure in-process libraries (`JwtService` signing) need no port.

## Errors

- `domain/` and `application/` throw only the shared business errors from `src/common/errors/` (`NotFoundError`, `ConflictError`, `InvalidInputError`, `UnprocessableError`, `UnauthenticatedError`, `ForbiddenError`, `UnavailableError`) or subclasses; `AllExceptionsFilter` maps them to HTTP. Keep the existing status codes and messages.
- `admin/`, `storefront/`, and `presentation/` (controllers, guards, strategies) may throw NestJS HTTP exceptions.
- The filter keeps mapping Prisma errors as a safety net; an adapter catches a Prisma error only to raise a specific business message.

## Transactions

- Services open a transaction with the project's `TransactionRunner` port: `await this.transactionRunner.run(async () => { ... })`. Adapters join the active transaction automatically (implemented with `@nestjs-cls/transactional` inside `infrastructure/` only).
- Do not pass `tx` through ports, do not use `@Transactional()` in services, and do not import `nestjs-cls` outside `infrastructure/`.
- A nested `run()` joins the outer transaction.
- Never send mail, upload files, or call external providers inside `run()`; do it after commit or through the outbox (ADR-0003).
- Row locks (`SELECT ... FOR UPDATE`) live in the adapter of the module that owns the table; callers request them with `{ lockForUpdate: true }`.

## Boundaries between modules and features

- Only the owning module writes or reads its tables (ownership matrix: `docs/canonical/architecture/11-database.md` §1).
- Module A may import from module B only `#src/modules/<b>/<b>.module.js` and B's single public class `#src/modules/<b>/application/<b>.service.js`. Public classes contain only methods other modules need, return plain types, and are the only provider B exports for business use.
- Allowed call direction: checkout → catalog, inventory, voucher, payment, auth; cart → catalog, inventory, auth; user-profile → auth; catalog → inventory; inventory, voucher and payment call no business module (checkout orchestrates online payment: IPN, settlement and expiry live in checkout).
- Inside one module, feature X may import only `domain/`, `presentation/` and `application/<y>.service.ts` (Y's public service) of feature Y; never Y's `ports/`, `infrastructure/` or other `application/` files.
- `common/`, `infrastructure/`, and `security/` never import `modules/`.

## File size

- Aim for about 150 lines per file; 200 lines (excluding blank lines and comments) is the hard limit enforced by `max-lines`. Split by responsibility. Generated code and test files are exempt; any other exception needs an in-file comment explaining why.

## Lint

- The rules are enforced by oxlint `no-restricted-imports`/`max-lines` overrides in `oxlint.json`, generated by `scripts/generate-oxlint-boundaries.ts`. Never hand-edit `oxlint.json`: change the script, run `npm run lint:boundaries`, and CI checks it with `npm run lint:boundaries:check`.
- Rules 1-6 apply to every directory under `src/modules/` automatically, so a new module is protected from its first commit. Rule 7 (`max-lines` 200, no relative imports) applies to all of `src/`.
- oxlint overrides replace each other (only the last matching one counts) and all patterns of one rule share a single gitignore matcher, so a `!` in one pattern re-includes matches of the others. The generator handles both; the probes in `scripts/oxlint-boundaries/` prove each rule (`npx vitest run scripts/oxlint-boundaries`).

## Shared pieces

- `src/common/errors/business-errors.ts` (the seven business errors) and `AllExceptionsFilter` mapping them.
- `TransactionRunner` (`src/infrastructure/database/transaction-runner.port.ts`, `run(work, opts?)` with `isolationLevel`/`timeout`/`maxWait`), implemented with `nestjs-cls` in `infrastructure/database/`.
- Shared ports: `MailSender`, `ImageStorage`, `AuditLog`, `IdempotencyStore` (`*.port.ts` next to their adapters).
