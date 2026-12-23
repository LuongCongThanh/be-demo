import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkBarrelsAndEntities, checkClockUsage, checkEnv, checkFileNames, checkPrisma, checkUsersTableAccess } from './check-conventions.js';

const roots: string[] = [];
function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'conventions-'));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

describe('R2 environment consistency', () => {
  it('R1 rejects direct process.env outside src/config', () => {
    const root = fixture({
      'src/config/env.validation.ts': 'export class EnvironmentVariables {}',
      '.env.example': '',
      'src/a.ts': 'const secret = process.env.JWT_ACCESS_SECRET;',
    });
    expect(checkEnv(root)).toContain('R1: direct process.env access is forbidden: src/a.ts');
  });

  it('rejects a ConfigService key missing declarations and .env.example', () => {
    const root = fixture({
      'src/config/env.validation.ts': 'export class EnvironmentVariables {\n  KNOWN?: string;\n}\n',
      '.env.example': 'KNOWN=\n',
      'src/a.ts': "const value = this.config.get<string>('MISSING');\n",
    });
    expect(checkEnv(root)).toEqual([
      'R2: ConfigService uses MISSING, missing from EnvironmentVariables',
      'R2: ConfigService uses MISSING, missing from .env.example',
    ]);
  });

  it('rejects a required variable that is empty in .env.example, except a secret', () => {
    const root = fixture({
      'src/config/env.validation.ts':
        'export class EnvironmentVariables {\n  POLICY_VERSION: string;\n  JWT_SECRET: string;\n  OPTIONAL_URL?: string;\n}\n',
      '.env.example': 'POLICY_VERSION=\nJWT_SECRET=\nOPTIONAL_URL=\n',
    });
    expect(checkEnv(root)).toEqual(['R2: required POLICY_VERSION is empty in .env.example; give it a working local value']);
  });

  it('allows matching used, declared, and example variables', () => {
    const root = fixture({
      'src/config/env.validation.ts': 'export class EnvironmentVariables {\n  JWT_SECRET?: string;\n}\n',
      '.env.example': 'JWT_SECRET=\n',
      'src/a.ts': "const value = this.config.get<string>('JWT_SECRET');\n",
    });
    expect(checkEnv(root)).toEqual([]);
  });
});

describe('R4/R5/R7 structure', () => {
  it('rejects barrels and entities', () => {
    const root = fixture({
      'src/index.ts': 'export {};',
      'src/modules/x/entities/x.ts': 'export {};',
    });
    expect(checkBarrelsAndEntities(root)).toEqual([
      'R4: barrel file is forbidden: src/index.ts',
      'R5: entities/ directory is forbidden: src/modules/x/entities/x.ts',
    ]);
  });

  it('rejects non-kebab-case source names', () => {
    const root = fixture({ 'src/BadName.ts': 'export {};', 'src/good-name.ts': 'export {};' });
    const errors = checkFileNames(root);
    expect(errors).toContain('R7: source file name is not kebab-case: src/BadName.ts');
  });

  it('rejects kebab-case source names without a role suffix', () => {
    const root = fixture({
      'src/modules/x/admin/controllers/widget.ts': 'export {};',
      'src/modules/x/admin/controllers/widget.controller.ts': 'export {};',
    });
    const errors = checkFileNames(root);
    expect(errors).toContain('R7: source file name is missing its role suffix: src/modules/x/admin/controllers/widget.ts');
  });

  it('rejects a .util.ts file in services/ or controllers/: helpers belong in utils/', () => {
    const root = fixture({
      'src/modules/x/services/widget-stats.util.ts': 'export {};',
      'src/modules/x/admin/controllers/widget-query.util.ts': 'export {};',
      'src/modules/x/services/widget.service.ts': 'export {};',
      'src/modules/x/utils/widget-stats.util.ts': 'export {};',
    });
    expect(checkFileNames(root).sort()).toEqual([
      'R7: source file name is missing its role suffix: src/modules/x/admin/controllers/widget-query.util.ts',
      'R7: source file name is missing its role suffix: src/modules/x/services/widget-stats.util.ts',
    ]);
  });

  it('accepts correct names and leaves generated files alone', () => {
    const root = fixture({
      'src/generated/prisma/BadName.ts': 'export {};',
      'src/modules/x/admin/controllers/widget.controller.ts': 'export {};',
      'src/modules/x/admin/dto/create-widget.dto.ts': 'export {};',
    });
    expect(checkFileNames(root)).toEqual([]);
  });
});

describe('R11 Prisma conventions', () => {
  it('rejects Float money, missing timezone, missing onDelete, and bad map', () => {
    const root = fixture({
      'prisma/schema/test.prisma': [
        'model TestModel {',
        '  id String @id',
        '  price Float',
        '  createdAt DateTime',
        '  user User @relation(fields: [userId], references: [id])',
        '}',
      ].join('\n'),
    });
    const errors = checkPrisma(root);
    expect(errors).toContain('R11: money must use BigInt: prisma/schema/test.prisma:3');
    expect(errors).toContain('R11: DateTime needs @db.Timestamptz(6): prisma/schema/test.prisma:4');
    expect(errors).toContain('R11: relation must declare onDelete: prisma/schema/test.prisma:5');
    expect(errors).toContain('R11: model TestModel needs a plural snake_case @@map');
  });

  it('allows BigInt, timestamptz, explicit onDelete, and @@map', () => {
    const root = fixture({
      'prisma/schema/test.prisma': [
        'model TestModel {',
        '  id String @id',
        '  price BigInt',
        '  createdAt DateTime @db.Timestamptz(6)',
        '  userId String',
        '  user User @relation(fields: [userId], references: [id], onDelete: Restrict)',
        '  @@map("test_models")',
        '}',
      ].join('\n'),
    });
    expect(checkPrisma(root)).toEqual([]);
  });

  it('rejects a money field stored as Int', () => {
    const root = fixture({ 'prisma/schema/a.prisma': 'model Item {\n  price Int\n  stock Int\n  @@map("items")\n}\n' });
    expect(checkPrisma(root)).toEqual(['R11: money field must use BigInt: prisma/schema/a.prisma:2']);
  });

  it('rejects a singular snake_case @@map', () => {
    const root = fixture({
      'prisma/schema/test.prisma': ['model TestModel {', '  id String @id', '  @@map("test_model")', '}'].join('\n'),
    });
    expect(checkPrisma(root)).toContain('R11: model TestModel needs a plural snake_case @@map');
  });
});

describe('R17 users table ownership', () => {
  it('TC-BOUND-001 (AC01): rejects a user delegate call outside auth and user-profile, with file:line', () => {
    const root = fixture({
      'src/modules/order/data/a.ts': 'const x = 1;\nawait tx.user.findMany({});\n',
      'src/modules/order/data/b.ts': 'await this.prisma\n  .user\n  .update({});\n',
      'prisma/tool.ts': 'await prisma.user.deleteMany();\n',
      'src/modules/order/data/c.ts': 'await tx.user?.findMany({});\nawait tx[\'user\'].count();\nawait tx["user"]?.findFirst({});\n',
    });
    expect(checkUsersTableAccess(root)).toEqual([
      expect.stringMatching(/^R17: .*: prisma\/tool\.ts:1$/),
      expect.stringMatching(/^R17: .*: src\/modules\/order\/data\/a\.ts:2$/),
      expect.stringMatching(/^R17: .*: src\/modules\/order\/data\/b\.ts:2$/),
      expect.stringMatching(/^R17: .*: src\/modules\/order\/data\/c\.ts:1$/),
      expect.stringMatching(/^R17: .*: src\/modules\/order\/data\/c\.ts:2$/),
      expect.stringMatching(/^R17: .*: src\/modules\/order\/data\/c\.ts:3$/),
    ]);
  });

  it('TC-BOUND-002 (AC01): rejects raw SQL on the users table', () => {
    const root = fixture({
      'src/modules/order/data/a.ts':
        'await q`SELECT 1 FROM users`;\nawait q`UPDATE "users" SET a = 1`;\nawait q`JOIN public.users u`;\n' +
        'await q`TRUNCATE users`;\nawait q`FROM "public"."users"`;\nawait q`JOIN public."users" u`;\nawait q`FROM "users"`;\n',
    });
    const errors = checkUsersTableAccess(root);
    expect(errors).toHaveLength(7);
    expect(errors[1]).toMatch(/^R17: .*: src\/modules\/order\/data\/a\.ts:2$/);
  });

  it('TC-BOUND-003 (AC01): allows auth, user-profile, seeds, specs, generated and look-alike names', () => {
    const code = 'await tx.user.findMany({});\nawait q`FROM users`;\n';
    const root = fixture({
      'src/modules/auth/data/a.ts': code,
      'src/modules/user-profile/data/a.ts': code,
      'prisma/seed.ts': code,
      'prisma/seed-admin.ts': code,
      'src/modules/order/data/a.spec.ts': code,
      'src/generated/a.ts': code,
      'src/modules/order/data/b.ts':
        '// update users from the form\n/* tx.user.findMany( */\n/* multi\nFROM users\n*/\nconst userId = 1; const users_count = 2; const u = order.user; const n = users.length;\nawait q`FROM users_archive`;\n',
    });
    expect(checkUsersTableAccess(root)).toEqual([]);
  });

  it('TC-BOUND-004 (AC02): does not catch relation access, a documented limit', () => {
    const root = fixture({
      'src/modules/order/data/a.ts': 'await tx.order.findMany({ include: { user: true } });\nconst { user } = tx;\nawait user.findMany({});\n',
    });
    expect(checkUsersTableAccess(root)).toEqual([]);
  });

  it('TC-BOUND-009 (AC03): the real repository has no R17 violation', () => {
    expect(checkUsersTableAccess(resolve('.'))).toEqual([]);
  });
});

describe('R18 business time through Clock', () => {
  it('TC-CLOCK-003: R18 reports new Date() and Date.now() in services/ and models/ with file:line', () => {
    const root = fixture({
      'src/modules/order/services/a.service.ts': 'const x = 1;\nconst now = new Date();\n',
      'src/modules/order/models/b.ts': 'export const at = (ttl: number) => Date.now() + ttl;\n',
      'src/modules/catalog/product/services/c.service.ts': 'const at = new Date( );\nconst later = new Date(Date.now() + 1);\n',
    });
    expect(checkClockUsage(root)).toEqual([
      expect.stringMatching(/^R18: .*: src\/modules\/catalog\/product\/services\/c\.service\.ts:1$/),
      expect.stringMatching(/^R18: .*: src\/modules\/catalog\/product\/services\/c\.service\.ts:2$/),
      expect.stringMatching(/^R18: .*: src\/modules\/order\/models\/b\.ts:1$/),
      expect.stringMatching(/^R18: .*: src\/modules\/order\/services\/a\.service\.ts:2$/),
    ]);
  });

  it('TC-CLOCK-004: R18 ignores specs, data/, src/infrastructure, new Date(value) and comments', () => {
    const code = 'const now = new Date();\nconst ms = Date.now();\n';
    const root = fixture({
      'src/modules/order/services/a.service.spec.ts': code,
      'src/modules/order/data/prisma-order.repository.ts': code,
      'src/modules/order/testing/fakes.ts': code,
      'src/infrastructure/clock/system-clock.ts': code,
      'src/modules/order/services/b.service.ts':
        '// new Date() is read through Clock\n/* Date.now() */\nconst at = new Date(value);\nconst copy = new Date(at.getTime() + 1);\nconst up = updatedAt.now;\n',
    });
    expect(checkClockUsage(root)).toEqual([]);
  });

  it('TC-CLOCK-005: the real repository has no R18 violation', () => {
    expect(checkClockUsage(resolve('.'))).toEqual([]);
  });
});

describe('CLI', () => {
  it('exits 1 and lists the violations, 0 when there are none', () => {
    const files = { 'src/config/env.validation.ts': 'class EnvironmentVariables {}', '.env.example': '', 'prisma/schema/a.prisma': '' };
    const run = (root: string) => spawnSync(process.execPath, [join(import.meta.dirname, 'check-conventions.ts')], { cwd: root, encoding: 'utf8' });
    expect(run(fixture(files))).toMatchObject({ status: 0, stdout: expect.stringContaining('passed') });
    expect(run(fixture({ ...files, 'src/index.ts': '' }))).toMatchObject({ status: 1, stderr: 'R4: barrel file is forbidden: src/index.ts\n' });
  });
});
