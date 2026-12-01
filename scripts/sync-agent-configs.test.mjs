import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import {
  checkCopilotHookSource,
  checkHookRegistrations,
  checkFileScopedRules,
  checkMcpServers,
  checkMirrors,
  checkSharedFlows,
  syncMirrors,
  watchMirrors,
} from './sync-agent-configs.mjs';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const fixtureGroups = [
  {
    name: 'fixture rules',
    source: '.agents/rules',
    roots: ['.agents/rules', '.codex/rules', '.github/rules'],
  },
];

async function createTestRoot(prefix) {
  return mkdtemp(join(tmpdir(), `agent-config-sync-${prefix}-`));
}

async function createFixture() {
  const root = await createTestRoot('mirror');
  const source = join(root, '.agents/rules/policy.md');
  await mkdir(join(root, '.agents/rules'), { recursive: true });
  await mkdir(join(root, '.codex/rules'), { recursive: true });
  await mkdir(join(root, '.github/rules'), { recursive: true });
  await writeFile(source, 'initial policy\n');
  await syncMirrors(root, { groups: fixtureGroups });
  return { root, source };
}

async function waitFor(predicate, timeoutMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail('Timed out waiting for the watcher to synchronize the mirror.');
}

test('checked-in agent mirrors and native hook registrations are consistent', async () => {
  assert.deepEqual(await checkMirrors(repoRoot), []);
  assert.deepEqual(await checkHookRegistrations(repoRoot), []);
  assert.deepEqual(await checkCopilotHookSource(repoRoot), []);
  assert.deepEqual(await checkMcpServers(repoRoot), []);
  assert.deepEqual(await checkFileScopedRules(repoRoot), []);
  assert.deepEqual(await checkSharedFlows(repoRoot), []);
});

test('watch starts only when the checked-in native hook registrations match', async () => {
  const controller = new AbortController();
  let markStarted;
  const watcherStarted = new Promise((resolve) => {
    markStarted = resolve;
  });
  const watcher = watchMirrors(repoRoot, {
    intervalMs: 50,
    signal: controller.signal,
    log: markStarted,
  });

  await watcherStarted;
  controller.abort();
  await watcher;
});

test('check rejects a hook registration removed from one native config', async (context) => {
  const root = await createTestRoot('hooks');
  context.after(() => rm(root, { recursive: true, force: true }));

  const configurations = [
    { path: '.claude/settings.json', hooks: '.claude/hooks' },
    { path: '.codex/hooks.json', hooks: '.codex/hooks' },
  ];
  const hookNames = [
    'after-pr-create.sh',
    'check-swagger-completeness.sh',
    'enforce-git-workflow.sh',
    'enforce-pr-template.sh',
    'protect-files.sh',
  ];

  for (const configuration of configurations) {
    const configPath = join(root, configuration.path);
    await mkdir(dirname(configPath), { recursive: true });
    await copyFile(join(repoRoot, configuration.path), configPath);
    for (const hookName of hookNames) {
      const hookPath = join(root, configuration.hooks, hookName);
      await mkdir(dirname(hookPath), { recursive: true });
      await writeFile(hookPath, '');
    }
  }

  const codexConfigPath = join(root, '.codex/hooks.json');
  const codexConfig = JSON.parse(await readFile(codexConfigPath, 'utf8'));
  codexConfig.hooks.PreToolUse = codexConfig.hooks.PreToolUse.map((registration) => ({
    ...registration,
    hooks: registration.hooks.filter((hook) => !hook.command.includes('protect-files.sh')),
  })).filter((registration) => registration.hooks.length > 0);
  await writeFile(codexConfigPath, JSON.stringify(codexConfig));

  const errors = await checkHookRegistrations(root);
  assert.ok(errors.some((error) => error.includes('.codex/hooks.json hook registrations differ')));
});

test('sync imports changes from a selected native mirror', async (context) => {
  const { root, source } = await createFixture();
  context.after(() => rm(root, { recursive: true, force: true }));

  const selectedMirror = join(root, '.codex/rules/policy.md');
  await writeFile(selectedMirror, 'updated from Codex\n');
  await syncMirrors(root, { groups: fixtureGroups, fromPath: '.codex/rules' });

  assert.equal(await readFile(source, 'utf8'), 'updated from Codex\n');
  assert.equal(await readFile(join(root, '.github/rules/policy.md'), 'utf8'), 'updated from Codex\n');
});

test('sync reports divergent edits and stale target-only files without changing them', async (context) => {
  const { root, source } = await createFixture();
  context.after(() => rm(root, { recursive: true, force: true }));

  const target = join(root, '.codex/rules/policy.md');
  const stale = join(root, '.codex/rules/retired-policy.md');
  await writeFile(target, 'Codex-only edit\n');
  await writeFile(stale, 'target-only content\n');

  await assert.rejects(syncMirrors(root, { groups: fixtureGroups }), (error) => {
    assert.match(error.message, /Sync conflict; no files were changed/);
    assert.match(error.message, /\.codex\/rules\/policy\.md differs/);
    assert.match(error.message, /\.codex\/rules\/retired-policy\.md exists only/);
    assert.match(error.message, /--from <mirror-root>/);
    assert.match(error.message, /--force/);
    return true;
  });

  assert.equal(await readFile(source, 'utf8'), 'initial policy\n');
  assert.equal(await readFile(target, 'utf8'), 'Codex-only edit\n');
  assert.equal(await readFile(stale, 'utf8'), 'target-only content\n');
});

test('force sync uses canonical files and removes stale target-only files', async (context) => {
  const { root } = await createFixture();
  context.after(() => rm(root, { recursive: true, force: true }));

  const target = join(root, '.codex/rules/policy.md');
  const stale = join(root, '.codex/rules/retired-policy.md');
  await writeFile(target, 'Codex-only edit\n');
  await writeFile(stale, 'target-only content\n');

  await syncMirrors(root, { groups: fixtureGroups, force: true });

  assert.equal(await readFile(target, 'utf8'), 'initial policy\n');
  await assert.rejects(readFile(stale), { code: 'ENOENT' });
});

test('watch propagates a single edit to every mirror', async (context) => {
  const { root, source } = await createFixture();
  context.after(() => rm(root, { recursive: true, force: true }));

  const controller = new AbortController();
  let markStarted;
  const watcherStarted = new Promise((resolve) => {
    markStarted = resolve;
  });
  const watcher = watchMirrors(root, {
    groups: fixtureGroups,
    intervalMs: 50,
    signal: controller.signal,
    log: markStarted,
    checkHooks: false,
  });
  await watcherStarted;
  await writeFile(source, 'updated while watching\n');
  await waitFor(async () => {
    const codex = await readFile(join(root, '.codex/rules/policy.md'), 'utf8');
    const github = await readFile(join(root, '.github/rules/policy.md'), 'utf8');
    return codex === 'updated while watching\n' && github === codex;
  });
  controller.abort();
  await watcher;
});

test('watch refuses conflicting simultaneous edits without overwriting either', async (context) => {
  const { root, source } = await createFixture();
  context.after(() => rm(root, { recursive: true, force: true }));

  const codex = join(root, '.codex/rules/policy.md');
  const github = join(root, '.github/rules/policy.md');
  const controller = new AbortController();
  let markStarted;
  const watcherStarted = new Promise((resolve) => {
    markStarted = resolve;
  });
  const watcher = watchMirrors(root, {
    groups: fixtureGroups,
    intervalMs: 1000,
    signal: controller.signal,
    log: markStarted,
    checkHooks: false,
  });

  await watcherStarted;
  await writeFile(source, 'source edit\n');
  await writeFile(codex, 'different Codex edit\n');
  await assert.rejects(watcher, /Sync conflict/);
  assert.equal(await readFile(source, 'utf8'), 'source edit\n');
  assert.equal(await readFile(codex, 'utf8'), 'different Codex edit\n');
  assert.equal(await readFile(github, 'utf8'), 'initial policy\n');
});

async function createFlowFixture() {
  const root = await createTestRoot('flows');
  const write = async (path, content) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  };
  for (const name of ['feature', 'ship']) {
    await write(
      `docs/agents/flows/${name}.md`,
      `---\nskills: [tdd]\n---\n\nFollow docs/agents/execution-workflow.md, then call \`tdd\`.\n`,
    );
    await write(`.agents/skills/${name}/SKILL.md`, `Follow docs/agents/flows/${name}.md.\n`);
  }
  await write('.agents/skills/tdd/SKILL.md', 'tdd\n');
  return { root, write };
}

test('shared flows pass when every entry skill points at its flow and named skills are vendored', async (context) => {
  const { root } = await createFlowFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  assert.deepEqual(await checkSharedFlows(root), []);
});

test('shared flows reject a flow that names a skill missing from .agents/skills', async (context) => {
  const { root, write } = await createFlowFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await write(
    'docs/agents/flows/feature.md',
    '---\nskills: [tdd, grill-with-docs]\n---\n\ndocs/agents/execution-workflow.md\n',
  );
  const errors = await checkSharedFlows(root);
  assert.ok(errors.some((error) => error.includes('docs/agents/flows/feature.md names skill grill-with-docs')));
});

test('shared flows reject an entry skill that does not reference its flow', async (context) => {
  const { root, write } = await createFlowFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await write('.agents/skills/ship/SKILL.md', 'Do the shipping steps here.\n');
  const errors = await checkSharedFlows(root);
  assert.ok(
    errors.some((error) => error.includes('.agents/skills/ship/SKILL.md must reference docs/agents/flows/ship.md')),
  );
});

test('shared flows reject a missing flow document', async (context) => {
  const { root } = await createFlowFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await rm(join(root, 'docs/agents/flows/ship.md'));
  const errors = await checkSharedFlows(root);
  assert.ok(errors.some((error) => error.includes('Missing shared flow: docs/agents/flows/ship.md')));
});

test('shared flows reject a Claude-only command that would shadow the shared skill', async (context) => {
  const { root, write } = await createFlowFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await write('.claude/commands/feature.md', 'Claude-only feature workflow\n');
  const errors = await checkSharedFlows(root);
  assert.ok(errors.some((error) => error.includes('.claude/commands/feature.md')));
});

test('shared flows reject a flow without a skills frontmatter list', async (context) => {
  const { root, write } = await createFlowFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await write('docs/agents/flows/ship.md', '# Ship\n\ndocs/agents/execution-workflow.md\n');
  const errors = await checkSharedFlows(root);
  assert.ok(errors.some((error) => error.includes('docs/agents/flows/ship.md must declare its skills')));
});

test('check rejects repository hooks under .github/hooks because Copilot already runs .claude/settings.json', async (context) => {
  const root = await createTestRoot('copilot-hooks');
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, '.github/hooks'), { recursive: true });
  await writeFile(join(root, '.github/hooks/hooks.json'), '{"version":1,"hooks":{}}');
  const errors = await checkCopilotHookSource(root);
  assert.ok(errors.some((error) => error.includes('.github/hooks/hooks.json')));
});

test('check accepts a repository without .github/hooks', async (context) => {
  const root = await createTestRoot('copilot-hooks-none');
  context.after(() => rm(root, { recursive: true, force: true }));
  assert.deepEqual(await checkCopilotHookSource(root), []);
});

async function writeFixture(root, path, content) {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), content);
}

async function createMcpFixture(names = ['context7', 'playwright']) {
  const root = await createTestRoot('mcp');
  await writeFixture(
    root,
    '.mcp.json',
    JSON.stringify({ mcpServers: Object.fromEntries(names.map((name) => [name, { command: 'npx' }])) }),
  );
  await writeFixture(
    root,
    '.vscode/mcp.json',
    JSON.stringify({ servers: Object.fromEntries(names.map((name) => [name, { type: 'stdio', command: 'npx' }])) }),
  );
  await writeFixture(
    root,
    '.codex/config.toml',
    names.map((name) => `[mcp_servers.${name}]\ncommand = "npx"\n`).join('\n'),
  );
  return root;
}

test('MCP check passes when every agent configures the same servers', async (context) => {
  const root = await createMcpFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  assert.deepEqual(await checkMcpServers(root), []);
});

test('MCP check rejects a server missing from one agent', async (context) => {
  const root = await createMcpFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFixture(root, '.vscode/mcp.json', JSON.stringify({ servers: { context7: { type: 'stdio' } } }));
  const errors = await checkMcpServers(root);
  assert.ok(errors.some((error) => error.includes('.vscode/mcp.json') && error.includes('playwright')));
});

test('MCP check rejects a missing agent MCP config', async (context) => {
  const root = await createMcpFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await rm(join(root, '.codex/config.toml'));
  const errors = await checkMcpServers(root);
  assert.ok(errors.some((error) => error.includes('.codex/config.toml')));
});

async function createRulesFixture() {
  const root = await createTestRoot('rules');
  await writeFixture(root, '.claude/rules/api.md', "---\npaths:\n  - 'src/**/*.ts'\n---\n\nAPI rules\n");
  await writeFixture(root, '.claude/rules/git.md', 'Always-on rule without paths\n');
  await writeFixture(
    root,
    '.github/instructions/api.instructions.md',
    "---\napplyTo: 'src/**/*.ts'\n---\n\nRead [rules](../../.claude/rules/api.md).\n",
  );
  await writeFixture(root, 'src/AGENTS.md', 'Read [rules](../.claude/rules/api.md).\n');
  return root;
}

test('file-scoped rule check passes when every scoped rule reaches Copilot and Codex', async (context) => {
  const root = await createRulesFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  assert.deepEqual(await checkFileScopedRules(root), []);
});

test('file-scoped rule check rejects a scoped rule no nested AGENTS.md references', async (context) => {
  const root = await createRulesFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFixture(root, 'src/AGENTS.md', 'No rule links here.\n');
  const errors = await checkFileScopedRules(root);
  assert.ok(errors.some((error) => error.includes('.claude/rules/api.md') && error.includes('AGENTS.md')));
});

test('file-scoped rule check rejects a scoped rule no Copilot instruction references', async (context) => {
  const root = await createRulesFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await rm(join(root, '.github/instructions/api.instructions.md'));
  const errors = await checkFileScopedRules(root);
  assert.ok(errors.some((error) => error.includes('.claude/rules/api.md') && error.includes('.github/instructions')));
});

test('MCP check reads quoted, commented, and indented Codex server tables', async (context) => {
  const root = await createMcpFixture(['context7', 'my.server']);
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFixture(
    root,
    '.codex/config.toml',
    '  [mcp_servers.context7] # docs\ncommand = "npx"\n\n[mcp_servers."my.server"]\ncommand = "npx"\n\n[mcp_servers.context7.env]\nA = "1"\n',
  );
  assert.deepEqual(await checkMcpServers(root), []);
});

test('MCP check names the file whose JSON is invalid', async (context) => {
  const root = await createMcpFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFixture(root, '.vscode/mcp.json', '{ not json');
  const errors = await checkMcpServers(root);
  assert.ok(errors.some((error) => error.includes('Invalid .vscode/mcp.json')));
});

test('MCP check rejects configs that declare no servers at all', async (context) => {
  const root = await createMcpFixture([]);
  context.after(() => rm(root, { recursive: true, force: true }));
  const errors = await checkMcpServers(root);
  assert.ok(errors.some((error) => error.includes('no MCP servers')));
});

test('file-scoped rule check requires the link in the AGENTS.md of every directory the rule covers', async (context) => {
  const root = await createRulesFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFixture(root, 'src/AGENTS.md', 'No rule links here.\n');
  await writeFixture(root, 'test/AGENTS.md', 'Read [rules](../.claude/rules/api.md).\n');
  const errors = await checkFileScopedRules(root);
  assert.ok(errors.some((error) => error.includes('.claude/rules/api.md') && error.includes('src/AGENTS.md')));
});

test('file-scoped rule check ignores paths: outside the frontmatter and reads CRLF frontmatter', async (context) => {
  const root = await createRulesFixture();
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFixture(root, '.claude/rules/body-only.md', '---\ndescription: x\n---\n\npaths: not frontmatter\n');
  await writeFixture(root, '.claude/rules/crlf.md', "---\r\npaths:\r\n  - 'prisma/**/*'\r\n---\r\n\r\nRule\r\n");
  const errors = await checkFileScopedRules(root);
  assert.ok(!errors.some((error) => error.includes('body-only.md')));
  assert.ok(errors.some((error) => error.includes('.claude/rules/crlf.md') && error.includes('prisma/AGENTS.md')));
});

// A Windows checkout with core.symlinks=false turns each symlinked mirror into a small text file holding the
// target path, while the git index keeps mode 120000 (task 67).
async function createSymlinkStubFixture() {
  const root = await createTestRoot('stub');
  const run = (...args) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  run('init', '-q');
  await mkdir(join(root, '.agents/rules/tool'), { recursive: true });
  await mkdir(join(root, '.codex/rules'), { recursive: true });
  await mkdir(join(root, '.github/rules/tool'), { recursive: true });
  await writeFile(join(root, '.agents/rules/tool/SKILL.md'), 'tool skill\n');
  await writeFile(join(root, '.github/rules/tool/SKILL.md'), 'tool skill\n');
  // The stub: a regular file whose content is the link target, staged as a symlink.
  const target = '../../.agents/rules/tool';
  await writeFile(join(root, '.codex/rules/tool'), target);
  const blob = run('hash-object', '-w', '.codex/rules/tool');
  run('update-index', '--add', '--cacheinfo', `120000,${blob},.codex/rules/tool`);
  return root;
}

test('check follows a symlink stub (core.symlinks=false) like a real symlink', async () => {
  const root = await createSymlinkStubFixture();
  try {
    assert.deepEqual(await checkMirrors(root, fixtureGroups), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('check still reports drift next to a symlink stub', async () => {
  const root = await createSymlinkStubFixture();
  try {
    await writeFile(join(root, '.github/rules/tool/SKILL.md'), 'edited by hand\n');
    assert.deepEqual(await checkMirrors(root, fixtureGroups), [
      'fixture rules/tool/SKILL.md: content or file mode differs',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('sync leaves a symlink stub in place and converges', async () => {
  const root = await createSymlinkStubFixture();
  try {
    await syncMirrors(root, { groups: fixtureGroups });
    assert.equal(await readFile(join(root, '.codex/rules/tool'), 'utf8'), '../../.agents/rules/tool');
    assert.deepEqual(await checkMirrors(root, fixtureGroups), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
