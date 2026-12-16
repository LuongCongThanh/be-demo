// Probes: each lint rule catches exactly one violation and lets the legal import through.
// Fixtures are written into a temp directory (not src/), linted with a config built by the real generator.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { buildOxlintConfig, findLegacyFolders } from '../generate-oxlint-boundaries.js';

// The package's JS entry run with node: the `.bin` shim is `oxlint.cmd` on Windows, which spawnSync cannot run without a shell.
const OXLINT = join(dirname(fileURLToPath(import.meta.url)), '../../node_modules/oxlint/bin/oxlint');
const work = mkdtempSync(join(tmpdir(), 'oxlint-boundary-probe-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

// Every module and feature uses the ADR 0024 folder names (models/, services/, services/contracts/, data/, api/).
const config = buildOxlintConfig({
  modules: ['alpha', 'beta', 'delta', 'gamma', 'shop'],
  features: { shop: ['cat', 'prod', 'tag'] },
});

type Diagnostic = { code: string; help?: string; filename: string };
const HELP_TAGS: [string, string][] = [
  ['R1:', 'R1'],
  ['R6:', 'R6'],
  ['Dùng @Authorize', 'permissions'],
];
const CODE_TAGS: [string, string][] = [
  ['eslint(max-lines)', 'max-lines'],
  ['eslint(no-nested-ternary)', 'nested-ternary'],
  ['eslint(max-depth)', 'max-depth'],
];
function diagnosticTag(d: Diagnostic): string | undefined {
  const rule = /^Luật (\d)/.exec(d.help ?? '')?.[1];
  if (rule) return `L${rule}`;
  if (d.code?.includes('no-explicit-any')) return 'R9';
  return HELP_TAGS.find(([prefix]) => d.help?.startsWith(prefix))?.[1] ?? CODE_TAGS.find(([code]) => d.code === code)?.[1];
}

let seq = 0;
/** Lints `files` (path -> content) and returns tags per file, e.g. ['L1', 'permissions']. */
function lint(files: Record<string, string>): Record<string, string[]> {
  const dir = join(work, String(seq++));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  writeFileSync(join(dir, 'oxlint.json'), JSON.stringify(config));
  const run = spawnSync(process.execPath, [OXLINT, '-c', 'oxlint.json', '-f', 'json', 'src'], {
    cwd: dir,
    encoding: 'utf8',
  });
  if (run.error || !run.stdout) {
    throw new Error(`oxlint did not run: ${run.error?.message ?? ''}\n${run.stderr ?? ''}`);
  }
  const { diagnostics } = JSON.parse(run.stdout) as {
    diagnostics: Diagnostic[];
  };
  const tags: Record<string, string[]> = Object.fromEntries(Object.keys(files).map((f) => [f, []]));
  for (const d of diagnostics) {
    const tag = diagnosticTag(d);
    if (tag) tags[d.filename]?.push(tag);
  }
  for (const [file, list] of Object.entries(tags)) tags[file] = [...new Set(list)].sort(); // oxlint prints each restricted import twice
  return tags;
}

const imp = (spec: string, names = 'x') => `import { ${names} } from '${spec}';\nvoid ${names.split(',')[0]!.trim()};\n`;
const one = (path: string, content: string) => lint({ [path]: content })[path];

describe('rule 1: models/ is pure', () => {
  it.each(['@nestjs/common', '#src/infrastructure/database/prisma.service.js', '#src/generated/prisma/client.js'])('rejects %s', (spec) =>
    expect(one('src/modules/alpha/models/a.ts', imp(spec))).toContain('L1'),
  );
  it('allows a sibling models import and node builtins', () => {
    expect(one('src/modules/alpha/models/a.ts', imp('#src/modules/alpha/models/b.js') + imp('node:fs'))).toEqual([]);
  });
});

describe('rule 2: services/ goes through contracts', () => {
  it.each([
    '#src/generated/prisma/client.js',
    '#src/infrastructure/database/prisma.service.js',
    'nestjs-cls',
    '@nestjs-cls/transactional',
    '#src/infrastructure/mail/smtp-mail.adapter.js',
    '#src/modules/alpha/data/prisma-alpha.repository.js',
  ])('rejects %s', (spec) => expect(one('src/modules/alpha/services/s.ts', imp(spec))).toContain('L2'));
  it('does not let a port allowance re-include another module or feature (rules 5 and 6 stay on)', () => {
    expect(one('src/modules/alpha/services/s.ts', imp('#src/modules/beta/data/beta.port.js'))).toContain('L5');
    expect(one('src/modules/shop/cat/services/s.ts', imp('#src/modules/shop/prod/data/x.port.js'))).toContain('L6');
  });
  it('allows shared *.port.js and its own ports', () => {
    const code = imp('#src/infrastructure/database/transaction-runner.port.js') + imp('#src/modules/alpha/services/contracts/p.js');
    expect(one('src/modules/alpha/services/s.ts', code)).toEqual([]);
  });
});

describe('rule 3: no HTTP exceptions in models/ and services/', () => {
  it.each(['models', 'services'])('rejects NotFoundException in %s', (layer) => {
    const path = `src/modules/alpha/${layer}/a.ts`;
    expect(one(path, imp('@nestjs/common', 'NotFoundException'))).toContain('L3');
  });
  it.each(['GoneException', 'ServiceUnavailableException', 'MisdirectedException'])('rejects %s', (name) => {
    expect(one('src/modules/alpha/models/a.ts', imp('@nestjs/common', name))).toContain('L3');
  });
  it('allows other @nestjs/common names in services/', () => {
    expect(one('src/modules/alpha/services/a.ts', imp('@nestjs/common', 'Injectable'))).toEqual([]);
  });
});

describe('rule 4: surfaces do not touch Prisma', () => {
  it.each(['admin', 'storefront', 'api'])('rejects PrismaService and generated in %s', (dir) => {
    const path = `src/modules/alpha/${dir}/c.ts`;
    const code = imp('#src/infrastructure/database/prisma.service.js') + imp('#src/generated/prisma/client.js', 'y');
    expect(one(path, code)).toEqual(['L4']);
  });
  it('allows services', () => {
    expect(one('src/modules/alpha/admin/c.ts', imp('#src/modules/alpha/services/alpha.service.js'))).toEqual([]);
  });
});

describe('rule 5: modules only see each other through two files', () => {
  const from = 'src/modules/alpha/services/s.ts';
  it('allows beta.module.js and services/beta.service.js', () => {
    expect(one(from, imp('#src/modules/beta/beta.module.js') + imp('#src/modules/beta/services/beta.service.js', 'y'))).toEqual([]);
  });
  it.each([
    '#src/modules/beta/models/rules.js',
    '#src/modules/beta/services/other.js',
    '#src/modules/beta/services/contracts/p.js',
    '#src/modules/gamma/gamma.service.js',
  ])('rejects %s', (spec) => expect(one(from, imp(spec))).toContain('L5'));
  it('applies to files at the module root too', () => {
    expect(one('src/modules/alpha/alpha.module.ts', imp('#src/modules/beta/models/rules.js'))).toContain('L5');
  });
});

describe('rule 6: features see each other through three things', () => {
  const from = 'src/modules/shop/cat/services/c.service.ts';
  it('allows models/, api/ and services/<y>.service.js', () => {
    const code =
      imp('#src/modules/shop/prod/models/d.js') +
      imp('#src/modules/shop/prod/api/p.js', 'y') +
      imp('#src/modules/shop/prod/services/prod.service.js', 'z');
    expect(one(from, code)).toEqual([]);
  });
  it.each([
    '#src/modules/shop/prod/data/repo.js',
    '#src/modules/shop/prod/services/contracts/p.js',
    '#src/modules/shop/prod/services/other.service.js',
    '#src/modules/shop/prod/admin/c.js',
  ])('rejects %s', (spec) => expect(one(from, imp(spec))).toContain('L6'));
  it('allows a feature to import itself', () => {
    expect(one(from, imp('#src/modules/shop/cat/models/d.js'))).toEqual([]);
  });
});

describe('R1/R6/R9: convention lint rules', () => {
  it('R6 rejects PartialType from mapped-types', () => {
    expect(one('src/modules/gamma/a.dto.ts', imp('@nestjs/mapped-types', 'PartialType'))).toContain('R6');
  });

  it('R6 allows PartialType from swagger', () => {
    expect(one('src/modules/gamma/a.dto.ts', imp('@nestjs/swagger', 'PartialType'))).toEqual([]);
  });

  it('R9 is an error in the generated config', () => {
    expect(config.rules['@typescript-eslint/no-explicit-any']).toBe('error');
  });
});

describe('readability guard rails', () => {
  it('rejects a nested ternary', () => {
    expect(one('src/modules/gamma/a.ts', 'export const f = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);\n')).toContain('nested-ternary');
  });

  it('allows a single ternary', () => {
    expect(one('src/modules/gamma/a.ts', 'export const f = (n: number) => (n > 0 ? 1 : 0);\n')).toEqual([]);
  });

  it('rejects blocks nested deeper than 4', () => {
    const deep = 'export function f(a: boolean) {\n  if (a) { if (a) { if (a) { if (a) { if (a) { return 1; } } } } }\n  return 0;\n}\n';
    expect(one('src/modules/gamma/a.ts', deep)).toContain('max-depth');
  });

  it('limits complexity and nesting depth in the generated config', () => {
    expect(config.rules['complexity']).toEqual(['error', { max: 20 }]);
    expect(config.rules['max-depth']).toEqual(['error', { max: 4 }]);
  });
});

describe('rule 7: size and relative imports', () => {
  const lines = (n: number, line: string) => Array.from({ length: n }, () => line).join('\n') + '\n';
  const code = (n: number) => lines(n, 'export const a = 1;').replace(/a = 1/g, () => `a${n++} = 1`);
  it('rejects 201 code lines, ignores blank and comment lines', () => {
    const files = {
      'src/modules/gamma/big.ts': code(201),
      'src/modules/gamma/padded.ts': code(200) + lines(50, '') + lines(50, '// note'),
    };
    const tags = lint(files);
    expect(tags['src/modules/gamma/big.ts']).toEqual(['max-lines']);
    expect(tags['src/modules/gamma/padded.ts']).toEqual([]);
  });
  it('exempts specs and generated code', () => {
    const tags = lint({
      'src/modules/gamma/big.spec.ts': code(201),
      'src/generated/g.ts': code(201),
    });
    expect(Object.values(tags).flat()).toEqual([]);
  });
  it.each(['./sibling.js', '../up.js'])('rejects relative import %s everywhere in src', (spec) => {
    expect(one('src/modules/gamma/s.ts', imp(spec))).toEqual(['L7']);
    expect(one('src/security/authorization/a.ts', imp(spec))).toEqual(['L7']);
  });
  it('leaves relative imports in generated code alone', () => {
    expect(one('src/generated/g.ts', imp('./sibling.js'))).toEqual([]);
  });
});

describe('overlapping groups keep every rule', () => {
  const guard = '#src/security/authorization/permissions/permissions.guard.js';
  it('a models file gets rules 1, 3, 5, 7 and permissions at once', () => {
    const code =
      imp('@nestjs/common', 'BadRequestException') + imp('#src/modules/beta/models/rules.js', 'y') + imp(guard, 'z') + imp('./sibling.js', 'w');
    expect(one('src/modules/alpha/models/a.ts', code)).toEqual(['L1', 'L3', 'L5', 'L7', 'permissions']);
  });
  it('a feature services file gets rules 2, 5, 6 and permissions at once', () => {
    const code =
      imp('nestjs-cls') + imp('#src/modules/beta/models/rules.js', 'y') + imp('#src/modules/shop/prod/data/repo.js', 'z') + imp(guard, 'w');
    expect(one('src/modules/shop/cat/services/c.service.ts', code)).toEqual(['L2', 'L5', 'L6', 'permissions']);
  });
  it('permissions are enforced in every module and only src/security/authorization may import the guard', () => {
    expect(one('src/modules/gamma/s.ts', imp(guard))).toEqual(['permissions']);
    expect(one('src/security/authorization/a.ts', imp(guard))).toEqual([]);
  });
});

describe('group folders in services/ and data/ keep the rules', () => {
  it('rule 1 and 3 apply to models/', () => {
    expect(one('src/modules/delta/models/m.ts', imp('@nestjs/common', 'NotFoundException'))).toEqual(['L1', 'L3']);
  });
  it('rule 2 applies to services/, including a group folder', () => {
    expect(one('src/modules/delta/services/login/s.ts', imp('#src/modules/delta/data/prisma/prisma-delta.repository.js'))).toContain('L2');
    expect(one('src/modules/delta/services/s.ts', imp('#src/infrastructure/database/prisma.service.js'))).toContain('L2');
  });
  it('services/ may import its own contracts and models', () => {
    const code = imp('#src/modules/delta/services/contracts/delta.repository.js') + imp('#src/modules/delta/models/delta.model.js', 'y');
    expect(one('src/modules/delta/services/login/s.ts', code)).toEqual([]);
  });
  it('rule 4 applies to api/', () => {
    expect(one('src/modules/delta/api/c.ts', imp('#src/infrastructure/database/prisma.service.js'))).toEqual(['L4']);
  });
  it('rule 5: other modules see services/delta.service.js, not the old application/ path', () => {
    expect(one('src/modules/alpha/services/s.ts', imp('#src/modules/delta/services/delta.service.js'))).toEqual([]);
    expect(one('src/modules/alpha/services/s.ts', imp('#src/modules/delta/services/login/s.js'))).toContain('L5');
    expect(one('src/modules/alpha/services/s.ts', imp('#src/modules/delta/application/delta.service.js'))).toContain('L5');
  });
  it('rule 6: a feature sees models/, api/ and services/<y>.service.js of another feature', () => {
    const from = 'src/modules/shop/cat/services/c.service.ts';
    const ok =
      imp('#src/modules/shop/tag/models/t.js') +
      imp('#src/modules/shop/tag/api/p.js', 'y') +
      imp('#src/modules/shop/tag/services/tag.service.js', 'z');
    expect(one(from, ok)).toEqual([]);
    expect(one(from, imp('#src/modules/shop/tag/services/contracts/r.js'))).toContain('L6');
    expect(one(from, imp('#src/modules/shop/tag/data/r.js'))).toContain('L6');
  });
});

describe('service specs run the real adapter (ticket 119, decision 7)', () => {
  it('a services/ spec may import its own data/ adapter, shared infrastructure and Prisma generated types', () => {
    const code =
      imp('#src/modules/delta/data/prisma/prisma-delta.repository.js') +
      imp('#src/infrastructure/database/testing/fake.js', 'y') +
      imp('#src/generated/prisma/client.js', 'z');
    expect(one('src/modules/delta/services/delta.service.spec.ts', code)).toEqual([]);
  });
  it('a services/ spec still may not import PrismaService, nestjs-cls or another module', () => {
    const code = imp('#src/infrastructure/database/prisma.service.js') + imp('nestjs-cls', 'w') + imp('#src/modules/beta/data/r.js', 'y');
    expect(one('src/modules/delta/services/delta.service.spec.ts', code)).toEqual(['L2', 'L5']);
  });
});

describe('old layer folder names are rejected', () => {
  const tree = (dirs: string[]) => {
    const root = join(work, `tree-${seq++}`);
    for (const d of dirs) mkdirSync(join(root, d), { recursive: true });
    return root;
  };
  it('finds nothing when every scope uses the new names', () => {
    expect(
      findLegacyFolders(tree(['alpha/services/contracts', 'alpha/models', 'alpha/data/prisma', 'shop/cat/api/dto', 'shop/cat/testing'])),
    ).toEqual([]);
  });
  it.each(['application', 'domain', 'infrastructure', 'presentation'])('reports %s in a module and in a feature', (name) => {
    expect(findLegacyFolders(tree([`alpha/${name}`, `shop/cat/${name}/x`, 'shop/cat/services']))).toEqual([`alpha/${name}`, `shop/cat/${name}`]);
  });
});

describe('rule 8: utils/ does not import its own HTTP surface or data/', () => {
  it.each(['api/x.js', 'admin/x.js', 'storefront/x.js', 'data/x.js'])('TC-BOUND-005 (AC04): module utils rejects own %s', (path) =>
    expect(one('src/modules/alpha/utils/u.ts', imp(`#src/modules/alpha/${path}`))).toContain('L8'),
  );
  it.each(['api/x.js', 'admin/x.js', 'storefront/x.js', 'data/x.js'])('TC-BOUND-005 (AC04): feature utils rejects own %s', (path) =>
    expect(one('src/modules/shop/cat/utils/u.ts', imp(`#src/modules/shop/cat/${path}`))).toContain('L8'),
  );
  it('TC-BOUND-006 (AC05): utils may import models, contracts, utils, common and shared ports', () => {
    const code =
      imp('#src/modules/alpha/models/m.js') +
      imp('#src/modules/alpha/services/contracts/c.port.js', 'b') +
      imp('#src/modules/alpha/utils/o.js', 'c') +
      imp('#src/common/errors/e.js', 'd') +
      imp('#src/infrastructure/mail/mail.port.js', 'e');
    expect(one('src/modules/alpha/utils/u.ts', code)).toEqual([]);
  });
  it('TC-BOUND-007 (AC05): utils still obeys rules 5, 6 and the relative-import ban', () => {
    expect(one('src/modules/alpha/utils/u.ts', imp('#src/modules/beta/data/r.js'))).toContain('L5');
    expect(one('src/modules/shop/cat/utils/u.ts', imp('#src/modules/shop/prod/data/r.js'))).toContain('L6');
    expect(one('src/modules/alpha/utils/u.ts', imp('./o.js'))).toContain('L7');
  });
});
