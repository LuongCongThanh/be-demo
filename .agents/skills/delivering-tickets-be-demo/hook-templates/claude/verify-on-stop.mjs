// Claude Code Stop: before the agent reports done, lint the files it edited and run their tests, with the commands in
// delivery.config.json (commands.lintFiles, commands.testFiles; placeholder {files}). A red check exits 2 so the agent
// keeps working; stop_hook_active allows one extra round only. Copied by install-hooks.mjs; the project owns this copy.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearEdited, readEdited } from './edited-files.mjs';

const MAX_FILES = 50;
const OUTPUT_TAIL = 4000;
const CODE = /\.(c|m)?[jt]sx?$|\.(py|go|rb|rs|java|kt|cs|php|vue|svelte)$/;

const quote = file => `"${file.replace(/"/g, '\\"')}"`;
export const fill = (template, files) => template.replace(/\{files\}/g, () => files.map(quote).join(' '));

// The file's own test next to it (foo.ts → foo.test.ts / foo.spec.ts / test_foo.py / foo_test.go), or itself when it is one.
export function testsOf(files, root, testPattern) {
  const tests = new Set();
  for (const file of files) {
    if (testPattern.test(file)) {
      tests.add(file);
      continue;
    }
    const { dir, name, ext } = path.posix.parse(file);
    const candidates = [`${name}.test${ext}`, `${name}.spec${ext}`, `test_${name}${ext}`, `${name}_test${ext}`];
    for (const candidate of candidates) {
      const test = dir ? `${dir}/${candidate}` : candidate;
      if (existsSync(path.join(root, test))) tests.add(test);
    }
  }
  return [...tests];
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (input.stop_hook_active) return 0;
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const configFile = path.join(root, 'delivery.config.json');
  const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : {};
  const commands = config.commands ?? {};
  const testPattern = new RegExp(config.testFilePattern ?? '(\\.|_)(test|spec)\\.[cm]?[jt]sx?$|(^|/)test_[^/]+\\.py$|_test\\.(py|go)$');

  const files = readEdited(input.session_id)
    .map(file => path.resolve(root, file))
    .filter(file => existsSync(file) && !path.relative(root, file).startsWith('..'))
    .map(file => path.relative(root, file).split(path.sep).join('/'))
    .filter(file => CODE.test(file));
  if (!files.length) {
    clearEdited(input.session_id);
    return 0;
  }
  const checked = files.slice(0, MAX_FILES);
  const run = command => spawnSync(command, { cwd: root, shell: true, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, env: { ...process.env, FORCE_COLOR: '0' } });

  const failures = [];
  if (commands.lintFiles) {
    const lint = run(fill(commands.lintFiles, checked));
    if (lint.status !== 0) failures.push(['lint', `${lint.stdout}${lint.stderr}`]);
  }
  const tests = testsOf(checked, root, testPattern);
  if (commands.testFiles && tests.length) {
    const result = run(fill(commands.testFiles, tests));
    if (result.status !== 0) failures.push([`tests (${tests.length} file(s))`, `${result.stderr}${result.stdout}`]);
  }
  if (!failures.length) {
    clearEdited(input.session_id);
    return 0;
  }
  const skipped = files.length - checked.length;
  console.error(
    [
      `verify-on-stop: checks failed for ${checked.length} edited file(s)${skipped > 0 ? ` (${skipped} more not checked)` : ''}.`,
      'Fix them before reporting the task as done, or tell the user why they cannot be fixed:',
      ...failures.map(([name, out]) => `\n## ${name}\n${out.trim().slice(-OUTPUT_TAIL)}`),
    ].join('\n'),
  );
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
