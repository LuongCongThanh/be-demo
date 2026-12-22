// Generates oxlint.json: the permissions rule, the max-lines rule, the relative-import ban and the
// per-module layer/boundary rules from docs/canonical/conventions/module-architecture-conventions.md §9.
//
// oxlint overrides REPLACE (never merge) `no-restricted-imports`, and for a file matched by several
// overrides only the last one counts. So every override below carries the complete rule set for its
// file group, and more specific groups come later. Do not edit the generated part of oxlint.json by hand.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';

// ---- Inputs (edit these) ----------------------------------------------------------------------

/** Features of the multi-feature modules (each repeats the layout inside `src/modules/<module>/<feature>/`). */
export const MODULE_FEATURES: Record<string, string[]> = {
  catalog: ['category', 'product', 'product-option', 'size-chart', 'pricing', 'fabric', 'style-option'],
  administration: ['compliance', 'settings', 'audit'],
};

// ---- Generator --------------------------------------------------------------------------------

const MAX_LINES = { max: 200, skipBlankLines: true, skipComments: true };

const PRISMA_SERVICE = '#src/infrastructure/database/prisma.service.js';
// Every HttpException subclass exported by @nestjs/common/exceptions (IntrinsicException is not one), plus the base class.
const HTTP_EXCEPTIONS = [
  'HttpException',
  'BadGatewayException',
  'BadRequestException',
  'ConflictException',
  'ForbiddenException',
  'GatewayTimeoutException',
  'GoneException',
  'HttpVersionNotSupportedException',
  'ImATeapotException',
  'InternalServerErrorException',
  'MethodNotAllowedException',
  'MisdirectedException',
  'NotAcceptableException',
  'NotFoundException',
  'NotImplementedException',
  'PayloadTooLargeException',
  'PreconditionFailedException',
  'RequestTimeoutException',
  'ServiceUnavailableException',
  'UnauthorizedException',
  'UnprocessableEntityException',
  'UnsupportedMediaTypeException',
];

/** Layer folders before ADR 0024. Every module now uses models/, services/, data/ and api/; these must not come back. */
const LEGACY_FOLDERS = ['application', 'domain', 'infrastructure', 'presentation'];

type PathRestriction = { name: string; message: string; importNames?: string[] };
type PatternRestriction = { group?: string[]; regex?: string; message: string };
type Restrictions = { paths: PathRestriction[]; patterns: PatternRestriction[] };

const PERMISSIONS_PATHS: PathRestriction[] = [
  {
    name: '#src/security/authorization/permissions/permissions.guard.js',
    message:
      'Dùng @Authorize(...) từ #src/security/authorization/permissions/authorize.decorator.js thay vì RequirePermissions/PermissionsGuard trực tiếp.',
  },
  {
    name: '#src/security/authorization/permissions/permissions.decorator.js',
    message:
      'Dùng @Authorize(...) từ #src/security/authorization/permissions/authorize.decorator.js thay vì RequirePermissions/PermissionsGuard trực tiếp.',
  },
];

const RELATIVE_IMPORT: PatternRestriction = {
  regex: '^\\.{1,2}(/|$)',
  message: 'Luật 7: không import tương đối; dùng alias #src/... (nếu không luật 5 và 6 bị lách).',
};

const MAPPED_TYPES: PathRestriction = {
  name: '@nestjs/mapped-types',
  message: 'R6: PartialType/OmitType/PickType phải import từ @nestjs/swagger.',
};

const noRestrictedImports = ({ paths, patterns }: Restrictions) => [
  'error',
  {
    ...(paths.length > 0 ? { paths } : {}),
    ...(patterns.length > 0 ? { patterns } : {}),
  },
];

const merge = (...parts: Partial<Restrictions>[]): Restrictions => ({
  paths: parts.flatMap((p) => p.paths ?? []),
  patterns: parts.flatMap((p) => p.patterns ?? []),
});

const BASE: Restrictions = { paths: [...PERMISSIONS_PATHS, MAPPED_TYPES], patterns: [RELATIVE_IMPORT] };

const DOMAIN_RULES: Restrictions = merge({
  patterns: [
    {
      group: ['@nestjs/**', '#src/infrastructure/**', '#src/generated/**'],
      message: 'Luật 1: models/ thuần, không import @nestjs, infrastructure hay generated.',
    },
  ],
});

// Rule 2 names only the shared infrastructure and the scope's OWN adapter folder. Its `!*.port.js`
// negations share one gitignore matcher with the patterns of rules 5 and 6, so a broad
// `#src/modules/**/data/**` negation would re-include another module's or feature's port and hide it
// from those rules. Other modules/features are rules 5/6's job.
// A service spec runs the service with its real adapter on a mocked Prisma client (ticket 119, decision 7):
// `spec` lets it import its own data/ adapters, shared infrastructure and Prisma generated types (for Prisma errors).
// PrismaService and nestjs-cls stay banned.
const servicesRules = (dir: string, spec = false): Restrictions => {
  const own = `#${dir}/data`;
  const cls = ['nestjs-cls', '@nestjs-cls/**'];
  return merge({
    paths: [{ name: PRISMA_SERVICE, message: 'Luật 2: services/ không import PrismaService; đi qua Port.' }],
    patterns: spec
      ? [{ group: cls, message: 'Luật 2: services/ không import nestjs-cls; đi qua Port.' }]
      : [
          {
            group: ['#src/generated/**', ...cls],
            message: 'Luật 2: services/ không import Prisma generated hay nestjs-cls; đi qua Port.',
          },
          {
            group: ['#src/infrastructure/**', '!#src/infrastructure/**/*.port.js', `${own}/**`, `!${own}/**/*.port.js`],
            message: 'Luật 2: services/ chỉ import port dùng chung (*.port.js) từ infrastructure/, không import adapter.',
          },
        ],
  });
};

const HTTP_EXCEPTION_RULES: Restrictions = merge({
  paths: [
    {
      name: '@nestjs/common',
      importNames: HTTP_EXCEPTIONS,
      message: 'Luật 3: models/ và services/ ném lỗi nghiệp vụ từ #src/common/errors, không ném HTTP exception.',
    },
  ],
});

const SURFACE_RULES: Restrictions = merge({
  paths: [{ name: PRISMA_SERVICE, message: 'Luật 4: admin/, storefront/, api/ không import PrismaService.' }],
  patterns: [
    {
      group: ['#src/generated/**'],
      message: 'Luật 4: admin/, storefront/, api/ không import Prisma generated.',
    },
  ],
});

// Rule 8 (ADR 0029 rule 4): utils/ holds helpers for use cases and surfaces, so it never imports the
// scope's own HTTP surfaces or data/ adapters. No `!` negation, so it cannot re-include rules 5 and 6.
const utilsRules = (dir: string): Restrictions =>
  merge({
    patterns: [
      {
        group: [`#${dir}/api/**`, `#${dir}/admin/**`, `#${dir}/storefront/**`, `#${dir}/data/**`],
        message: 'Luật 8: utils/ không import api/, admin/, storefront/ hay data/ của chính module (ADR 0029 luật 4).',
      },
    ],
  });

// One pattern per other module, with no self-negation: oxlint compiles every pattern of a rule into ONE
// gitignore matcher, so a `!` in one pattern re-includes matches of the others (probe: a `!#src/modules/<self>/**`
// silently disabled rules 2 and 6). Each negation below only names that module's two public files.
const crossModuleRules = (self: string, all: string[]): Restrictions =>
  merge({
    patterns: all
      .filter((other) => other !== self)
      .map((other) => ({
        group: [`#src/modules/${other}/**`, `!#src/modules/${other}/${other}.module.js`, `!#src/modules/${other}/services/${other}.service.js`],
        message: `Luật 5: ${self} chỉ import ${other}.module.js và services/${other}.service.js của module ${other}.`,
      })),
  });

const crossFeatureRules = (module: string, self: string, features: string[]): Restrictions =>
  merge({
    patterns: features
      .filter((other) => other !== self)
      .map((other) => ({
        group: [
          `#src/modules/${module}/${other}/**`,
          `!#src/modules/${module}/${other}/models/**`,
          `!#src/modules/${module}/${other}/api/**`,
          `!#src/modules/${module}/${other}/services/${other}.service.js`,
        ],
        message: `Luật 6: feature ${self} chỉ import models/, api/ và services/${other}.service.js của feature ${other}.`,
      })),
  });

type Override = { files: string[]; excludeFiles?: string[]; rules: Record<string, unknown> };

const importOverride = (files: string[], restrictions: Restrictions): Override => ({
  files,
  rules: { 'no-restricted-imports': noRestrictedImports(restrictions) },
});

export type GeneratorInput = {
  /** Directory names under src/modules. */
  modules: string[];
  features: Record<string, string[]>;
};

export function buildOxlintConfig(input: GeneratorInput) {
  const { modules, features } = input;
  const overrides: Override[] = [];

  // Every src file: permissions + relative-import ban + max-lines (generated code is exempt).
  overrides.push({
    files: ['src/**'],
    excludeFiles: ['src/generated/**'],
    rules: {
      'no-restricted-imports': noRestrictedImports(BASE),
      'max-lines': ['error', MAX_LINES],
    },
  });
  // R1 exempts the config boundary itself: env validation/configuration may read process.env
  // only if it is implemented there, while the rest of src/ must use ConfigService.
  overrides.push(
    importOverride(['src/config/**'], {
      paths: [...PERMISSIONS_PATHS, MAPPED_TYPES],
      patterns: [RELATIVE_IMPORT],
    }),
  );
  // The authorization module defines the guard, so it may import it; the relative-import ban still applies.
  overrides.push(importOverride(['src/security/authorization/**'], { paths: [], patterns: [RELATIVE_IMPORT] }));

  for (const module of modules) {
    const root = `src/modules/${module}`;
    const moduleFeatures = features[module] ?? [];
    const cross = crossModuleRules(module, modules);
    // Least specific first: the whole module, then each feature, then each layer folder.
    overrides.push(importOverride([`${root}/**`], merge(BASE, cross)));
    const scopes =
      moduleFeatures.length > 0
        ? moduleFeatures.map((f) => ({ dir: `${root}/${f}`, scope: `${module}/${f}`, feature: f }))
        : [{ dir: root, scope: module, feature: undefined }];
    for (const { dir, scope, feature } of scopes) {
      const crossFeature = feature ? crossFeatureRules(module, feature, moduleFeatures) : merge();
      const scoped = merge(BASE, cross, crossFeature);
      if (feature) overrides.push(importOverride([`${dir}/**`], scoped));
      overrides.push(importOverride([`${dir}/models/**`], merge(scoped, DOMAIN_RULES, HTTP_EXCEPTION_RULES)));
      overrides.push(importOverride([`${dir}/services/**`], merge(scoped, servicesRules(dir), HTTP_EXCEPTION_RULES)));
      overrides.push(importOverride([`${dir}/services/**/*.spec.ts`], merge(scoped, servicesRules(dir, true), HTTP_EXCEPTION_RULES)));
      overrides.push(importOverride([`${dir}/admin/**`, `${dir}/storefront/**`, `${dir}/api/**`], merge(scoped, SURFACE_RULES)));
      overrides.push(importOverride([`${dir}/utils/**`], merge(scoped, utilsRules(dir))));
    }
  }

  // Exemptions last (max-lines is a different rule, so these do not touch the import rules above).
  overrides.push({
    files: ['src/generated/**', '**/*.spec.ts', '**/*.e2e-spec.ts'],
    rules: { 'max-lines': 'off' },
  });

  return {
    $schema: 'https://raw.githubusercontent.com/oxc-project/oxc/main/crates/oxc_linter/src/rules.rs',
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      // Readability guard rails, kept because they cost almost nothing (not bug catchers).
      'no-nested-ternary': 'error',
      complexity: ['error', { max: 20 }],
      'max-depth': ['error', { max: 4 }],
      'no-restricted-imports': noRestrictedImports({ paths: PERMISSIONS_PATHS, patterns: [] }),
    },
    env: { node: true },
    overrides,
  };
}

// ---- CLI --------------------------------------------------------------------------------------

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function listModules(): string[] {
  const dir = join(ROOT, 'src/modules');
  return readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isDirectory())
    .sort();
}

/** Every folder under `modulesDir` named like a pre-ADR 0024 layer, as paths relative to `modulesDir`. */
export function findLegacyFolders(modulesDir: string): string[] {
  const found: string[] = [];
  const walk = (rel: string): void => {
    for (const entry of readdirSync(join(modulesDir, rel), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (LEGACY_FOLDERS.includes(entry.name)) found.push(child);
      walk(child);
    }
  };
  walk('');
  return found.sort();
}

export async function render(input: GeneratorInput): Promise<string> {
  const text = JSON.stringify(buildOxlintConfig(input), null, 2);
  const options = (await resolveConfig(join(ROOT, 'oxlint.json'))) ?? {};
  return format(text, { ...options, parser: 'json' });
}

async function main(): Promise<void> {
  const mode = process.argv[2];
  const legacy = findLegacyFolders(join(ROOT, 'src/modules'));
  if (legacy.length > 0) {
    console.error(
      `Old layer folder names under src/modules (ADR 0024: use models/, services/, services/contracts/, data/, api/):\n${legacy.map((p) => `  src/modules/${p}`).join('\n')}`,
    );
    process.exit(1);
  }
  const input: GeneratorInput = { modules: listModules(), features: MODULE_FEATURES };
  const target = join(ROOT, 'oxlint.json');
  const expected = await render(input);
  if (mode === '--check') {
    if (readFileSync(target, 'utf8') !== expected) {
      console.error('oxlint.json is out of date with scripts/generate-oxlint-boundaries.ts. Run: npm run lint:boundaries');
      process.exit(1);
    }
    console.log('oxlint.json matches the generator.');
    return;
  }
  writeFileSync(target, expected);
  console.log('Wrote oxlint.json.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
