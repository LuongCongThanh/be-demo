import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function filesUnder(root: string, predicate: (path: string) => boolean = () => true): string[] {
  if (!statSync(root).isDirectory()) return [];
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    return statSync(path).isDirectory() ? filesUnder(path, predicate) : predicate(path) ? [path] : [];
  });
}

// Variables that hold a secret: .env.example leaves them empty even when they are required.
const SECRET_NAME = /(SECRET|PASSWORD|TOKEN|_KEY)$/;

export function checkEnv(root: string): string[] {
  const src = join(root, 'src');
  const used = new Set<string>();
  const errors: string[] = [];
  if (statSync(src).isDirectory()) {
    for (const file of filesUnder(src, (path) => path.endsWith('.ts'))) {
      const rel = relative(root, file).replace(/\\/g, '/');
      const text = readFileSync(file, 'utf8');
      const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      if (!rel.startsWith('src/config/') && /\bprocess\.env(?:\.|\[)/.test(code)) {
        errors.push(`R1: direct process.env access is forbidden: ${rel}`);
      }
      for (const match of text.matchAll(/\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\.get(?:OrThrow)?(?:<[^>]+>)?\(\s*['"`]([A-Z][A-Z0-9_]*)['"`]/g)) {
        used.add(match[1]!);
      }
    }
  }
  const validation = readFileSync(join(root, 'src/config/env.validation.ts'), 'utf8');
  const declared = new Set([...validation.matchAll(/^\s*([A-Z][A-Z0-9_]*)[?!]?:/gm)].map((match) => match[1]!));
  const example = readFileSync(join(root, '.env.example'), 'utf8');
  const inExample = new Set([...example.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]!));
  for (const key of [...used].sort()) {
    if (!declared.has(key)) errors.push(`R2: ConfigService uses ${key}, missing from EnvironmentVariables`);
    if (!inExample.has(key)) errors.push(`R2: ConfigService uses ${key}, missing from .env.example`);
  }
  for (const key of [...declared].sort()) {
    if (!inExample.has(key)) errors.push(`R2: EnvironmentVariables declares ${key}, missing from .env.example`);
  }
  // A required variable left empty in .env.example makes a fresh copy fail at startup. Secrets stay
  // empty on purpose: each developer generates their own instead of sharing a committed value.
  const required = [...validation.matchAll(/^\s*([A-Z][A-Z0-9_]*):/gm)].map((match) => match[1]!);
  const emptyInExample = new Set([...example.matchAll(/^([A-Z][A-Z0-9_]*)=[ \t]*$/gm)].map((match) => match[1]!));
  for (const key of required.sort()) {
    if (emptyInExample.has(key) && !SECRET_NAME.test(key)) {
      errors.push(`R2: required ${key} is empty in .env.example; give it a working local value`);
    }
  }
  return errors;
}

export function checkBarrelsAndEntities(root: string): string[] {
  const src = join(root, 'src');
  const errors: string[] = [];
  for (const file of filesUnder(src)) {
    const rel = relative(root, file).replace(/\\/g, '/');
    if (rel.endsWith('/index.ts')) errors.push(`R4: barrel file is forbidden: ${rel}`);
    if (rel.includes('/entities/')) errors.push(`R5: entities/ directory is forbidden: ${rel}`);
  }
  return errors;
}

export function checkFileNames(root: string): string[] {
  const src = join(root, 'src');
  const errors: string[] = [];
  const roleSuffixes: Array<[RegExp, RegExp]> = [
    [/\/(?:services\/contracts)\//, /\.(?:repository|verifier|port)\.ts$/],
    [/\/(?:controllers)\//, /\.(?:controller|decorator|util|spec)\.ts$/],
    [/\/dto\//, /\.(?:dto|decorator|spec)\.ts$/],
    [/\/(?:guards)\//, /\.(?:guard|strategy|spec)\.ts$/],
    [/\/(?:decorators)\//, /\.(?:decorator|spec)\.ts$/],
    [/\/(?:strategies)\//, /\.(?:strategy|spec)\.ts$/],
    [/\/(?:mappers)\//, /\.(?:mapper|spec)\.ts$/],
    [/\/(?:services)\//, /\.(?:service|util|spec)\.ts$/],
  ];
  for (const file of filesUnder(src, (path) => path.endsWith('.ts'))) {
    const rel = relative(root, file).replace(/\\/g, '/');
    if (rel.startsWith('src/generated/')) continue;
    const name = rel.split('/').at(-1)!;
    const stem = name.split('.')[0]!;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(stem)) errors.push(`R7: source file name is not kebab-case: ${rel}`);
    const role = roleSuffixes.find(([folder]) => folder.test(rel));
    if (role && !role[1].test(name)) errors.push(`R7: source file name is missing its role suffix: ${rel}`);
  }
  return errors;
}

export function checkPrisma(root: string): string[] {
  const schemaDir = join(root, 'prisma/schema');
  const errors: string[] = [];
  for (const file of filesUnder(schemaDir, (path) => path.endsWith('.prisma'))) {
    const rel = relative(root, file).replace(/\\/g, '/');
    const text = readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]!;
      if (/^\s*\w+\s+DateTime/.test(line) && !line.includes('@db.Timestamptz(6)')) {
        errors.push(`R11: DateTime needs @db.Timestamptz(6): ${rel}:${i + 1}`);
      }
      if (/^\s*\w+\s+(Decimal|Float)\b/.test(line)) errors.push(`R11: money must use BigInt: ${rel}:${i + 1}`);
      if (/^\s*(?:price|amount|subtotal|discount|shippingFee|total|unitPrice|lineTotal|voucherDiscount|value)\s+(?:Int|Float|Decimal)\b/.test(line)) {
        errors.push(`R11: money field must use BigInt: ${rel}:${i + 1}`);
      }
    }
    for (const match of text.matchAll(/@relation\(([^)]*)\)/g)) {
      const relation = match[1]!;
      if (relation.includes('fields:') && !relation.includes('onDelete:')) {
        const line = text.slice(0, match.index ?? 0).split(/\r?\n/).length;
        errors.push(`R11: relation must declare onDelete: ${rel}:${line}`);
      }
    }
    const modelMatches = [...text.matchAll(/^model\s+([A-Z][A-Za-z0-9]*)\s*\{/gm)];
    for (let m = 0; m < modelMatches.length; m += 1) {
      const match = modelMatches[m]!;
      const model = match[1]!;
      if (!/^[A-Z][A-Za-z0-9]*$/.test(model)) {
        errors.push(`R11: model name must be singular PascalCase: ${model}`);
      }
      const start = match.index ?? 0;
      const end = m + 1 < modelMatches.length ? (modelMatches[m + 1]!.index ?? text.length) : text.length;
      const block = text.slice(start, end);
      if (!/@@map\("[a-z0-9]+(?:_[a-z0-9]+)*s"\)/.test(block)) {
        errors.push(`R11: model ${model} needs a plural snake_case @@map`);
      }
    }
  }
  return errors;
}

export function checkConventions(root = resolve('.')): string[] {
  return [...checkEnv(root), ...checkBarrelsAndEntities(root), ...checkFileNames(root), ...checkPrisma(root)];
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const errors = checkConventions();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log('Convention structure checks passed.');
}
