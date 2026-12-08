import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [base = 'origin/dev', head = 'HEAD'] = process.argv.slice(2);

const diff = spawnSync('git', ['diff', '--name-only', '--diff-filter=ACMR', `${base}...${head}`], {
  cwd: root,
  encoding: 'utf8',
});
if (diff.status !== 0) {
  console.error(diff.stderr);
  process.exit(diff.status ?? 1);
}

const files = diff.stdout
  .split(/\r?\n/)
  .map((file) => file.trim())
  .filter((file) => /\.(?:[cm]?js|[cm]?ts|json|md|ya?ml|prisma)$/.test(file));

if (files.length === 0) {
  console.log('No supported changed files require formatting.');
  process.exit(0);
}

const prettier = resolve(root, 'node_modules/prettier/bin/prettier.cjs');
const result = spawnSync(process.execPath, [prettier, '--check', ...files], {
  cwd: root,
  encoding: 'utf8',
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exit(result.status ?? 1);
