import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  COMMIT_TYPES,
  MAX_TITLE_LENGTH,
  SHORT_BODY_TYPES,
  changeGroup,
  needsE2e,
  changeGroupOf,
  ciScope,
  validateTypeMatchesChanges,
  commitTypeOf,
  isDependabotCommit,
  validateCommitMessage,
  validatePullRequestBody,
} from './git-policy.mjs';

const bodyWithType = (type) => `# Pull Request

## 1. Type
- [x] ${type}

## 2. Summary
- **Thay đổi:** x.

## 3. Input / Output
### Input
- x.
### Output
- x.

## 4. Changes
- **Other:** x.

## 5. Verification
- [x] Code review: no findings
`;

test('accepts every commit type as the PR Type', () => {
  assert.equal(COMMIT_TYPES.length, 13);
  for (const type of COMMIT_TYPES) {
    assert.deepEqual(validatePullRequestBody(bodyWithType(type)), { valid: true, errors: [] }, type);
  }
});

test('reads the type from a Conventional Commits title', () => {
  assert.equal(commitTypeOf('feat(cart)!: add guest cart'), 'feat');
  assert.equal(commitTypeOf('ci: bump actions'), 'ci');
  assert.equal(commitTypeOf('Update readme'), undefined);
});

test('requires the ticked PR Type to match the title type when a title is given', () => {
  assert.equal(validatePullRequestBody(bodyWithType('ci'), { title: 'ci(workflows): add labels' }).valid, true);
  const mismatch = validatePullRequestBody(bodyWithType('chore'), { title: 'fix(tooling): pass on Windows' });
  assert.equal(mismatch.valid, false);
  assert.match(mismatch.errors.join('\n'), /"chore" must match the title type "fix"/);
  assert.equal(validatePullRequestBody(bodyWithType('docs'), { title: 'Update docs' }).valid, false);
});

test('limits the PR title, so the squash commit on dev stays within the line limit', () => {
  const title = (length) => 'fix(cart): '.padEnd(length, 'x');
  const check = (text) => validatePullRequestBody(bodyWithType('fix'), { title: text }).errors;
  assert.deepEqual(check(title(MAX_TITLE_LENGTH)), []);
  assert.match(check(title(MAX_TITLE_LENGTH + 1)).join('\n'), /^Tiêu đề tối đa 90 ký tự .*\(hiện 91\)$/);
});

// The CLI must block wherever the file is copied to, not only from scripts/.
test('the CLI blocks an invalid body from any folder name', () => {
  const policy = fileURLToPath(new URL('./git-policy.mjs', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'git-policy-'));
  try {
    const copy = join(dir, 'shared', 'git', 'git-policy.mjs');
    mkdirSync(join(dir, 'shared', 'git'), { recursive: true });
    copyFileSync(policy, copy);
    const bad = join(dir, 'bad.md');
    const good = join(dir, 'good.md');
    writeFileSync(bad, 'no template here');
    writeFileSync(good, bodyWithType('fix'));
    for (const script of [policy, copy]) {
      const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
      assert.equal(run('pr', bad).status, 1, script);
      assert.equal(run('pr', good).status, 0, script);
      assert.equal(run('pr', good, 'docs: x').status, 1, script);
      assert.equal(run('pr', good, 'fix: x').status, 0, script);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects AI attribution in commit messages', () => {
  const result = validateCommitMessage('chore(agent): improve guardrails\n\nCo-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>\n');

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /AI\/tool\/agent attribution/);
});

test('rejects additional AI attribution trailer variants', () => {
  for (const trailer of ['Assisted-by: Copilot', 'Reviewed-by: Claude', 'Generated-by: Codex']) {
    assert.equal(validateCommitMessage(`chore(agent): improve guardrails\n\n${trailer}\n`).valid, false);
  }
});

test('rejects AI tool names in commit subjects and bodies', () => {
  for (const message of ['feat: update Claude integration', 'chore: refactor\n\nCopilot implementation notes']) {
    assert.equal(validateCommitMessage(message).valid, false);
  }
});

test('rejects a PR body that is missing the template sections', () => {
  const result = validatePullRequestBody('# Summary\n\nInline body');

  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 3);
});

test('accepts a template-shaped PR body', () => {
  const body = `# Pull Request

## 1. Type
- [x] chore

## 2. Summary
- **Thay đổi:** Thêm validator Git/PR.
- **Lý do:** Các guardrail sử dụng cùng quy tắc.
- **Kết quả:** Commit và PR được kiểm tra trước khi tạo.

## 3. Input / Output
### Input
- PR hoặc commit mới.

### Output
- Exit code xác nhận hợp lệ hoặc lỗi cụ thể.

## 4. Changes
- **Configuration:** Thêm validator dùng chung.

## 5. Verification
- [x] Unit tests: passed
- [x] Code review: passed with no findings

## 6. Reviewer Notes
- **Breaking Changes:** Không.

## 7. References
- **Related PR:** không.
`;

  assert.deepEqual(validatePullRequestBody(body), { valid: true, errors: [] });
});

test('a chore/docs-style PR may keep only sections 1, 2 and 5; a feat/fix PR may not', () => {
  const short = (type) =>
    `# Pull Request\n\n## 1. Type\n\n- [x] ${type}\n\n## 2. Summary\n\n- **Thay đổi:** x\n\n## 5. Verification\n\n- [x] Code review: no findings\n`;
  for (const type of SHORT_BODY_TYPES) {
    assert.deepEqual(validatePullRequestBody(short(type), { title: `${type}: x` }), { valid: true, errors: [] }, type);
  }
  assert.deepEqual(validatePullRequestBody(short('docs')), { valid: true, errors: [] });
  const feat = validatePullRequestBody(short('feat'), { title: 'feat(cart): x' });
  assert.equal(feat.valid, false);
  assert.ok(feat.errors.includes('Missing required section: ## 3. Input / Output'));
  assert.equal(validatePullRequestBody(short('fix')).valid, false);
});

test('sorts changed files into change groups and takes the heaviest', () => {
  assert.equal(changeGroupOf('docs/plan/README.md'), 'docs');
  assert.equal(changeGroupOf('.github/workflows/ci.yml'), 'ci');
  assert.equal(changeGroupOf('scripts/check-docs.ts'), 'tooling');
  assert.equal(changeGroupOf('.claude/hooks/agent-guard.test.ts'), 'tooling');
  assert.equal(changeGroupOf('src/cart/cart.test.tsx'), 'test');
  assert.equal(changeGroupOf('e2e/checkout.spec.ts'), 'test');
  assert.equal(changeGroupOf('src/cart/cart.ts'), 'code');
  assert.equal(changeGroupOf('package.json'), 'code');
  assert.equal(changeGroup(['README.md', '.github/workflows/ci.yml']), 'ci');
  assert.equal(changeGroup(['README.md', 'src/a.ts']), 'code');
  assert.equal(changeGroup([]), 'docs');
});

test('a docs PR changes only docs and a test PR only tests and docs', () => {
  assert.equal(validateTypeMatchesChanges('docs(plan): x', ['docs/a.md', 'README.md']).valid, true);
  assert.equal(validateTypeMatchesChanges('docs(plan): x', ['docs/a.md', 'src/a.ts']).valid, false);
  assert.equal(validateTypeMatchesChanges('test(cart): x', ['src/a.test.ts', 'docs/a.md']).valid, true);
  assert.equal(validateTypeMatchesChanges('test(cart): x', ['src/a.ts']).valid, false);
  assert.equal(validateTypeMatchesChanges('test(tooling): x', ['scripts/hooks/hook-parity.spec.ts']).valid, true);
  assert.equal(validateTypeMatchesChanges('test(tooling): x', ['scripts/hooks/run.ts']).valid, false);
  assert.equal(validateTypeMatchesChanges('docs(x): x', ['scripts/a.spec.ts']).valid, false);
  assert.equal(validateTypeMatchesChanges('chore(config): x', ['src/a.ts']).valid, true);
});

test('e2e runs when any file is a test or app code', () => {
  assert.equal(needsE2e(['test/a.e2e-spec.ts', 'scripts/x.ts']), true);
  assert.equal(needsE2e(['prisma/schema/a.prisma']), true);
  assert.equal(needsE2e(['src/a.ts', 'README.md']), true);
  assert.equal(needsE2e(['scripts/x.ts', '.github/workflows/ci.yml', 'docs/a.md']), false);
  assert.equal(needsE2e([]), false);
});

test('a script that the app build or its tests use counts as code', () => {
  for (const file of [
    'scripts/write-openapi.ts',
    'scripts/category-leaf-audit.ts',
    'scripts/legacy-auth-backup.sql',
    'scripts\\e2e-contract-coverage.ts',
  ]) {
    assert.equal(changeGroupOf(file), 'code', file);
  }
  assert.equal(changeGroupOf('scripts/category-leaf-audit.spec.ts'), 'tooling');
  assert.equal(needsE2e(['scripts/legacy-auth-restore.sql']), true);
});

test('every script that src/ or test/ mentions counts as code, so a change to it runs the app jobs', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const listed = spawnSync('git', ['ls-files', 'src/*.ts', 'test/*.ts'], { cwd: root, encoding: 'utf8' }).stdout;
  const mentioned = new Set();
  for (const file of listed.split('\n').filter(Boolean)) {
    for (const [path] of readFileSync(join(root, file), 'utf8').matchAll(/\bscripts\/[\w./-]+\.(?:[cm]?[jt]s|sql|sh)\b/g)) {
      mentioned.add(path.replace(/\.js$/, '.ts'));
    }
  }
  assert.ok(mentioned.size >= 4, `expected the known scripts, found: ${[...mentioned].join(', ')}`);
  assert.deepEqual(
    [...mentioned].filter((path) => changeGroupOf(path) !== 'code'),
    [],
    'add these to APP_SCRIPT in scripts/git-policy.mjs',
  );
});

test('ciScope turns on only the jobs that the changed files can affect', () => {
  const none = { types: false, app: false, code: false, tooling: false };
  const all = { types: true, app: true, code: true, tooling: true };
  assert.deepEqual(ciScope(['docs/a.md', 'README.md']), none);
  assert.deepEqual(ciScope(['.github/workflows/pr-title.yml', '.github/dependabot.yml']), none);
  assert.deepEqual(ciScope(['test/cart/a.e2e-spec.ts', 'docs/a.md']), { ...none, types: true, app: true });
  assert.deepEqual(ciScope(['src/a.ts']), { ...all, tooling: false });
  assert.deepEqual(ciScope(['prisma/schema/user.prisma']), { ...all, tooling: false });
  assert.deepEqual(ciScope(['scripts/check-secrets.ts']), { ...none, types: true, tooling: true });
  assert.deepEqual(ciScope(['.claude\\hooks\\a.sh']), { ...none, types: true, tooling: true });
  // Used by both: the app jobs and the tooling specs run.
  assert.deepEqual(ciScope(['scripts/category-leaf-audit.ts']), all);
  // Read by the hook specs.
  assert.deepEqual(ciScope(['.github/pull_request_template.md']), { ...none, tooling: true });
  // Symlinked or copied skill mirrors and agent rules, Markdown included.
  assert.deepEqual(ciScope(['.github/instructions/api-conventions.instructions.md']), { ...none, tooling: true });
  assert.deepEqual(ciScope(['.claude/rules/git-workflow.md']), { ...none, tooling: true });
  // Root config and the CI workflow itself can affect every job.
  for (const file of ['package.json', 'package-lock.json', 'tsconfig.json', '.nvmrc', '.github/workflows/ci.yml']) {
    assert.deepEqual(ciScope(['docs/a.md', file]), all, file);
  }
  // An empty diff is unexpected: run everything.
  assert.deepEqual(ciScope([]), all);
});

test('only a ci or revert PR changes a workflow', () => {
  assert.equal(validateTypeMatchesChanges('ci: x', ['.github/workflows/ci.yml', 'scripts/a.ts']).valid, true);
  assert.equal(validateTypeMatchesChanges('revert: x', ['.github/workflows/ci.yml']).valid, true);
  assert.equal(validateTypeMatchesChanges('chore(readme): x', ['README.md', '.github/workflows/ci.yml']).valid, false);
  assert.equal(validateTypeMatchesChanges('fix(ci): x', ['.github/workflows\\ci.yml']).valid, false);
  assert.equal(validateTypeMatchesChanges('chore: x', ['.github/dependabot.yml']).valid, true);
});

test('accepts the template without an optional section 6', () => {
  const body = `# Pull Request

## 1. Type
- [x] fix

## 2. Summary
- **Thay đổi:** Sửa validator.

## 3. Input / Output
### Input
- PR body.
### Output
- Validation result.

## 4. Changes
- **Other:** Validator.

## 5. Verification
- [x] Code review: no findings
`;

  assert.deepEqual(validatePullRequestBody(body), { valid: true, errors: [] });
});

const DEPENDABOT_SIGNOFF = 'Signed-off-by: dependabot[bot] <support@github.com>';

test('recognises Dependabot commits, including squash-merged ones', () => {
  for (const message of [
    `chore(deps): bump openai from 4.52.0 to 4.53.0\n\nBumps openai.\n\n${DEPENDABOT_SIGNOFF}\n`,
    `chore(deps-dev): bump vitest from 3.0.0 to 3.1.0 (#140)\r\n\r\n${DEPENDABOT_SIGNOFF}\r\n`,
    `ci(deps): bump the actions-minor-patch group with 2 updates\n\n${DEPENDABOT_SIGNOFF}`,
  ]) {
    assert.equal(isDependabotCommit(message), true, message);
  }
});

test('does not treat other commits as Dependabot commits', () => {
  for (const message of [
    'chore(deps): bump openai from 4.52.0 to 4.53.0',
    `feat: update Claude integration\n\n${DEPENDABOT_SIGNOFF}`,
    `chore(deps): update lockfile\n\n${DEPENDABOT_SIGNOFF}`,
    '',
  ]) {
    assert.equal(isDependabotCommit(message), false, message);
  }
});

test('reports each PR body problem by name, and only that problem', () => {
  const good = bodyWithType('fix');
  const review = '- [x] Code review: no findings';
  for (const [body, errors] of [
    [good.replace('- [x] fix', '- [x] fix\n- [x] feat'), ['Tick exactly one PR Type checkbox (found 2)']],
    [good.replace('- [x] fix', '- [ ] fix'), ['Tick exactly one PR Type checkbox (found 0)']],
    [good.slice(0, good.indexOf('## 5.')), ['Missing required section: ## 5. Verification', 'Missing PR verification section']],
    [good.replace(review, '- [x] Lint: passed'), ['Record the code-review outcome under ## 5. Verification']],
    [good.replace(review, '- [ ] Code review: no findings'), ['Record the code-review outcome under ## 5. Verification']],
    [good.replace(review, '- [x] Lint: passed') + `\n## 6. Reviewer Notes\n${review}\n`, ['Record the code-review outcome under ## 5. Verification']],
    [good.replace(review, '- [x] Code review: skipped'), ['Code review outcome says review was skipped or not run']],
    [`${good}\nGenerated with Claude\n`, ['PR body không được chứa AI/tool/agent attribution']],
  ]) {
    assert.deepEqual(validatePullRequestBody(body).errors, errors);
  }
});

test('one tooling file among others is enough to run the tooling tests', () => {
  assert.equal(ciScope(['docs/a.md', 'scripts/x.ts']).tooling, true);
});

test('the CLI exits 0 when valid, 1 when blocked and 2 when it cannot decide', () => {
  const policy = fileURLToPath(new URL('./git-policy.mjs', import.meta.url));
  const run = (args, input = '') => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [policy, ...args], { encoding: 'utf8', input });
    return { status, stdout, stderr };
  };
  for (const [args, input, status, output] of [
    [['commit', '-'], 'fix(cart): keep the total', 0, /^$/],
    [['commit', '-'], 'fix(cart): keep the total\n\nCo-authored-by: Claude', 1, /^Blocked: Commit message/],
    [['changes', '-', 'docs: x'], 'docs/a.md\n', 0, /^$/],
    [['changes', '-', 'docs: x'], 'docs/a.md\nsrc/a.ts\n', 1, /^Blocked: A "docs" PR.*src\/a\.ts/],
    [['group', '-'], 'docs/a.md\r\nsrc/a.ts\r\n', 0, /^code\n$/],
    [[], '', 2, /^Usage/],
    [['pr'], '', 2, /^Usage/],
    [['pr', 'no-such-file.md'], '', 2, /^Could not read no-such-file\.md/],
    [['mystery', '-'], '', 2, /^Unknown policy kind: mystery/],
  ]) {
    const result = run(args, input);
    assert.equal(result.status, status, args.join(' '));
    assert.match(result.stdout + result.stderr, output, args.join(' '));
  }
});
