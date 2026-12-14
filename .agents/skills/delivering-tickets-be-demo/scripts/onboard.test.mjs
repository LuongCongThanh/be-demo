import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyHooks, planHooks } from './install-hooks.mjs';
import { DEFAULT_CONFIG, mergeConfig } from './lib/config.mjs';
import { configProblems, loadSchema, validate } from './lib/schema.mjs';
import { makeProject, runScript } from './lib/test-helpers.mjs';
import {
  BLOCK_END,
  BLOCK_START,
  capabilitySignals,
  commandResolves,
  findPaths,
  gitInfo,
  ignoredDeliveryPaths,
  packageInfo,
  renderBlock,
  scanProject,
  scanSummary,
  upsertBlock,
  verifyProject,
  writeBlocks,
} from './onboard.mjs';

const configOf = raw => mergeConfig(DEFAULT_CONFIG, raw);

test('the default config and an empty config match the schema', () => {
  const { companions, ...rest } = DEFAULT_CONFIG;
  assert.deepEqual(configProblems({ ...rest, companions, $schema: 'x' }), []);
  assert.deepEqual(configProblems({}), []);
});

test('the schema reports typos, wrong types, bad enums and invalid regexes where they were written', () => {
  const problems = configProblems({
    langauge: 'vi',
    git: { flow: 'merge', branchPattern: '(' },
    retro: { every: 0 },
    agents: ['claude', 'cursor'],
    capabilities: { i18n: { tool: 'x' }, e2e: { enabled: 'yes' } },
    projectScripts: [{ name: 'seed' }],
    docs: { testing: ['docs/testing/'], standards: 3 },
  });
  for (const expected of [
    'langauge: unknown field',
    'git.flow: must be one of push, pr',
    'git.branchPattern: invalid regex',
    'retro.every: must be ≥ 1',
    'agents[1]: must be one of claude, codex, copilot',
    'capabilities.i18n: missing enabled',
    'capabilities.e2e.enabled: expected boolean, got string',
    'projectScripts[0]: missing command',
    'docs.standards: expected string or array, got integer',
  ]) {
    assert.ok(problems.some(problem => problem.startsWith(expected)), `${expected}\n${problems.join('\n')}`);
  }
  assert.equal(problems.length, 9);
  assert.throws(() => validate({}, { $ref: '#/nope' }), /unsupported \$ref/);
  assert.ok(loadSchema().$defs.strings);
});

test('start-run reports an invalid config and fails', () => {
  const project = makeProject({ config: { git: { flow: 'merge' } } });
  const result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1', '--agent', 'claude']);
  assert.equal(result.code, 1);
  assert.match(result.out, /CONFIG INVALID git\.flow: must be one of push, pr/);
  project.cleanup();
});

test('findPaths matches files, folders and one-segment wildcards', () => {
  const project = makeProject({ config: null, git: false, files: { 'CLAUDE.md': 'x', '.claude/rules/a.md': 'x', '.claude/rules/b.txt': 'x', 'docs/testing/x.md': 'x', 'docs/test-plan.md': 'x', 'jest.config.js': 'x' } });
  assert.deepEqual(findPaths(project.root, ['CLAUDE.md', 'AGENTS.md', '.claude/rules/*.md']), ['CLAUDE.md', '.claude/rules/a.md']);
  assert.deepEqual(findPaths(project.root, ['docs/testing/', 'docs/*test*', 'jest.config.*', 'nope/*']), ['docs/testing/', 'docs/test-plan.md', 'jest.config.js']);
  assert.deepEqual(findPaths(project.root, ['CLAUDE.md/']), []);
  project.write('docs/11-NAMING_CONVENTIONS.md', 'x');
  assert.deepEqual(findPaths(project.root, ['docs/*naming*']), ['docs/11-NAMING_CONVENTIONS.md']);
  project.cleanup();
});

test('packageInfo finds the manager, guesses commands and lists destructive scripts as reference only', () => {
  const pkg = { scripts: { lint: 'eslint .', typecheck: 'tsc', test: 'jest', 'test:e2e': 'playwright test', dev: 'next dev', 'db:reset': 'x', seed: 'x', deploy: 'x' }, devDependencies: { jest: '1', '@playwright/test': '1', 'next-intl': '1' } };
  const project = makeProject({ config: null, git: false, files: { 'package.json': pkg, 'yarn.lock': '' } });
  const info = packageInfo(project.root);
  assert.equal(info.manager.name, 'yarn');
  assert.deepEqual(info.steps, { lint: 'yarn lint', typecheck: 'yarn typecheck', test: 'yarn test', e2e: 'yarn test:e2e', dev: 'yarn dev' });
  assert.deepEqual(info.referenceOnly, ['db:reset', 'seed', 'deploy']);
  assert.deepEqual(Object.keys(capabilitySignals(project.root, info.deps)).sort(), ['e2e', 'i18n', 'related-tests']);
  project.cleanup();
});

test('capabilitySignals reads env key names (never values), MCP servers and contract files', () => {
  const project = makeProject({ config: null, git: false, files: { '.env.local': 'NEXT_PUBLIC_API_BASE_URL=https://secret.example\nTOKEN=abc\n', '.mcp.json': { mcpServers: { atlassian: {}, github: {} } }, 'openapi.yaml': 'x', 'tsconfig.json': '{}' } });
  const signals = capabilitySignals(project.root, []);
  assert.deepEqual(signals['real-api'], ['.env.local: NEXT_PUBLIC_API_BASE_URL']);
  assert.deepEqual(signals['doc-source'], ['mcp server atlassian']);
  assert.deepEqual(signals['api-contract'], ['openapi.yaml']);
  assert.deepEqual(signals['scoped-typecheck'], ['tsconfig.json']);
  assert.ok(!JSON.stringify(signals).includes('secret.example'));
  project.cleanup();
});

test('gitInfo guesses the ticket key from recent subjects', () => {
  const project = makeProject({ config: null, files: { 'README.md': 'x' } });
  for (const subject of ['SHOP-1: a', 'SHOP-2: b', 'OPS-3: c']) {
    project.write('f.txt', subject);
    project.commitAll(subject);
  }
  const info = gitInfo(project.root);
  assert.equal(info.keyPatternGuess, '(?:SHOP|OPS)-\\d+');
  assert.equal(info.defaultBranch, 'main');
  assert.equal(info.recentSubjects[0], 'OPS-3: c');
  project.cleanup();
});

test('ignoredDeliveryPaths finds .gitignore lines that hide committed delivery folders', () => {
  const project = makeProject({ config: null, git: false, files: { '.gitignore': 'node_modules\n/.delivery/\nevidence/**\n# docs/tickets\n!docs/tickets\n.delivery-old\n' } });
  assert.deepEqual(ignoredDeliveryPaths(project.root, DEFAULT_CONFIG), ['/.delivery/', 'evidence/**']);
  project.cleanup();
});

test('agent blocks render per agent, replace only their markers and create files only with --create', () => {
  const config = configOf({ agents: ['claude', 'codex', 'copilot'], paths: { tickets: 'docs/work' } });
  const block = renderBlock({ agent: 'codex', config });
  assert.ok(block.startsWith(BLOCK_START) && block.endsWith(BLOCK_END));
  assert.match(block, /`\$delivering-tickets <KEY>`/);
  assert.match(block, /Ticket docs: `docs\/work\/<KEY>\/`/);
  assert.match(block, /`reference\/agents\/codex\.md`/);
  assert.equal(upsertBlock(`# Top\n\n${BLOCK_START}\nold\n${BLOCK_END}\n\n## Tail\n`, 'NEW'), '# Top\n\nNEW\n\n## Tail\n');
  assert.equal(upsertBlock('', 'NEW'), 'NEW\n');

  const project = makeProject({ config: null, git: false, files: { 'CLAUDE.md': '# Project\n\nown rules\n' } });
  assert.deepEqual(writeBlocks({ cwd: project.root, config }), ['UPDATED CLAUDE.md', 'MISSING AGENTS.md: not created (rerun with --create after the user approves)', 'MISSING .github/copilot-instructions.md: not created (rerun with --create after the user approves)']);
  assert.ok(project.read('CLAUDE.md').startsWith('# Project\n\nown rules\n\n<!-- delivering-tickets:start -->'));
  assert.deepEqual(writeBlocks({ cwd: project.root, config, create: true }), ['SAME CLAUDE.md', 'CREATED AGENTS.md', 'CREATED .github/copilot-instructions.md']);
  project.cleanup();
});

test('commandResolves checks scripts, local binaries, files and programs without running them', () => {
  const project = makeProject({ config: null, git: false, files: { 'node_modules/.bin/jest': '', 'tools/check.mjs': '' } });
  const scripts = { lint: 'eslint .' };
  const check = (command, onPathCheck = () => false) => commandResolves(command, { cwd: project.root, scripts, onPathCheck, skillRoot: project.root });
  assert.equal(check('yarn lint').ok, true);
  assert.equal(check('npm run lint -- --fix').ok, true);
  assert.equal(check('yarn jest --runTestsByPath {files}').ok, true);
  assert.equal(check('npm test').ok, true);
  assert.deepEqual(check('pnpm typecheck'), { ok: false, why: 'no package script or binary "typecheck"' });
  assert.equal(check('npx jest {files}').ok, true);
  assert.equal(check('npx tsc --noEmit').ok, false);
  assert.equal(check('node tools/check.mjs {files}').ok, true);
  assert.equal(check('node {skill}/tools/check.mjs').ok, true);
  assert.equal(check('node tools/missing.mjs').ok, false);
  assert.equal(check('CI=1 go test ./...', name => name === 'go').ok, true);
  assert.equal(check('make lint').ok, false);
  project.cleanup();
});

test('verifyProject is green after config, hooks, blocks and the onboarding doc are in place', () => {
  const config = { agents: ['claude'], commands: { lint: 'npm run lint', testFiles: 'node tools/test.mjs {files}' }, capabilities: { i18n: { enabled: true, check: 'node tools/i18n.mjs' } } };
  const project = makeProject({ config, files: { 'package.json': { scripts: { lint: 'eslint .' } }, 'tools/test.mjs': '', 'tools/i18n.mjs': '', 'docs/delivery/onboarding.md': '# Onboarding\n' } });
  const red = verifyProject({ cwd: project.root, onPathCheck: () => false });
  assert.ok(red.lines.includes('ONBOARD VERIFY RED (8)'), red.lines.join('\n'));
  assert.ok(red.lines.some(line => line.startsWith('FAIL hook .git/hooks/commit-msg does not run')));
  assert.ok(red.lines.some(line => line.startsWith('FAIL block claude CLAUDE.md: file missing')));

  applyHooks(planHooks({ cwd: project.root, config: configOf(config) }), { cwd: project.root, write: true });
  writeBlocks({ cwd: project.root, config: configOf(config), create: true });
  const green = verifyProject({ cwd: project.root, onPathCheck: () => false });
  assert.equal(green.failures, 0, green.lines.join('\n'));
  assert.ok(green.lines.includes('OK command lint (script lint)'));
  assert.ok(green.lines.includes('OK capability i18n check (file tools/i18n.mjs)'));
  assert.equal(green.lines.at(-1), 'ONBOARD VERIFY OK');

  project.write('.gitignore', '.delivery/\n');
  project.write('delivery.config.json', { ...config, retro: { every: 0 } });
  const again = verifyProject({ cwd: project.root, onPathCheck: () => false });
  assert.ok(again.lines.includes('FAIL config retro.every: must be ≥ 1'));
  assert.ok(again.lines.includes('FAIL .gitignore hides .delivery/ (ADR 0005: committed)'));
  project.cleanup();
});

test('scanProject collects the checklist, and the CLI prints JSON with a summary on stderr', () => {
  const project = makeProject({ config: null, files: { 'AGENTS.md': '# Agents\n', '.husky/pre-commit': 'npx lint-staged\n', 'package.json': { scripts: { test: 'vitest' }, devDependencies: { vitest: '1' } } } });
  const scan = scanProject({ cwd: project.root, agentsOnMachine: ['codex'] });
  assert.equal(scan.configExists, false);
  assert.equal(scan.skillVersion, '0.1.0');
  assert.deepEqual(scan.checklist.find(entry => entry.item === 'Hook manager').found, ['.husky/']);
  assert.deepEqual(scan.hooks.gitHooks, ['.husky/pre-commit']);
  assert.deepEqual(scan.instructionBlocks, { claude: 'file missing', codex: 'no block', copilot: 'file missing' });
  assert.ok(scanSummary(scan).includes('COMMAND test: npm run test (guess, confirm)'));

  const cli = runScript(project, 'onboard.mjs', ['--scan']);
  assert.equal(cli.code, 0);
  assert.equal(JSON.parse(cli.stdout).configExists, false);
  assert.match(cli.stderr, /^SCAN delivering-tickets 0\.1\.0; config missing/);
  assert.match(cli.stderr, /HOOK MANAGER husky/);
  assert.equal(runScript(project, 'onboard.mjs', []).code, 2);
  project.cleanup();
});
