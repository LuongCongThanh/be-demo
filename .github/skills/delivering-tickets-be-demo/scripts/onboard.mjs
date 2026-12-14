// Onboarding helper (reference/onboarding.md). Run from the project root:
//   node <skill>/scripts/onboard.mjs --scan > .delivery/onboarding-scan.json   # JSON on stdout, summary on stderr
//   node <skill>/scripts/onboard.mjs --write-blocks [--create]               # agent instruction blocks (after approval)
//   node <skill>/scripts/onboard.mjs --verify                                # config, commands, hooks, blocks
// It only reads, except --write-blocks, which rewrites the text between the block markers and nothing else.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { AGENTS } from './lib/agent.mjs';
import { parseArgs } from './lib/args.mjs';
import { CONFIG_FILE, fillCommand, loadConfig, posix } from './lib/config.mjs';
import { git } from './lib/git.mjs';
import { fail, isMain, SKILL_ROOT } from './lib/main.mjs';
import { configProblems } from './lib/schema.mjs';
import { hookManager, planHooks } from './install-hooks.mjs';
import { onPath } from './install.mjs';

export const BLOCK_START = '<!-- delivering-tickets:start -->';
export const BLOCK_END = '<!-- delivering-tickets:end -->';
export const AGENT_FILES = { claude: 'CLAUDE.md', codex: 'AGENTS.md', copilot: '.github/copilot-instructions.md' };
const INVOCATION = {
  claude: '`/delivering-tickets <KEY>`',
  codex: '`$delivering-tickets <KEY>`',
  copilot: '"Use the /delivering-tickets skill for <KEY>"',
};

// reference/onboarding-checklist.md as data: where to look; the agent classifies what is found.
export const CHECKLIST = [
  ['instructions', 'Claude Code instructions', ['CLAUDE.md', 'CLAUDE.local.md', '.claude/rules/*.md']],
  ['instructions', 'Codex / generic instructions', ['AGENTS.md']],
  ['instructions', 'Copilot instructions', ['.github/copilot-instructions.md', '.github/instructions/*.instructions.md']],
  ['instructions', 'Agent settings and hooks', ['.claude/settings.json', '.claude/hooks/', '.codex/hooks.json', '.codex/config.toml', '.github/hooks/']],
  ['instructions', 'Installed project skills', ['.claude/skills/', '.agents/skills/', '.github/skills/']],
  ['domain', 'Glossary', ['GLOSSARY.md', 'GLOSSARY-MAP.md', 'CONTEXT.md', 'docs/glossary*']],
  ['domain', 'ADRs', ['docs/adr/', 'docs/decisions/', 'adr/']],
  ['standards', 'Coding standards', ['CONTRIBUTING.md', 'docs/*convention*', 'docs/*standard*', '.editorconfig']],
  ['standards', 'Naming / structure', ['docs/*naming*', 'docs/*structure*']],
  ['standards', 'Test docs', ['docs/testing/', 'docs/*test*', 'TESTING.md']],
  ['standards', 'E2E conventions', ['e2e/CONVENTIONS.md', 'e2e/README.md', 'cypress/README.md']],
  ['standards', 'Test runner', ['jest.config.*', 'vitest.config.*', 'pytest.ini', 'pyproject.toml', 'go.mod']],
  ['standards', 'E2E runner', ['playwright.config.*', 'cypress.config.*']],
  ['standards', 'Lint / format', ['eslint.config.*', '.eslintrc*', 'biome.json', 'ruff.toml', '.prettierrc*']],
  ['standards', 'Typecheck', ['tsconfig*.json', 'mypy.ini', 'pyrightconfig.json']],
  ['commands', 'Project scripts', ['package.json', 'scripts/', 'Makefile', 'justfile', 'Taskfile.yml']],
  ['commands', 'CI', ['.github/workflows/', '.gitlab-ci.yml', 'azure-pipelines.yml']],
  ['git', 'Hook manager', ['.husky/', 'lefthook.yml', '.lefthook.yml', '.pre-commit-config.yaml']],
  ['git', 'Commit rules', ['commitlint.config.*', '.commitlintrc*']],
  ['git', 'PR template', ['.github/PULL_REQUEST_TEMPLATE.md', '.github/pull_request_template.md', 'docs/pull_request_template.md']],
  ['sources', 'MCP servers', ['.mcp.json']],
  ['sources', 'API contract', ['openapi.*', 'swagger.*', 'docs/openapi.*', 'api/openapi.*']],
  ['sources', 'Env files (names only)', ['.env', '.env.*']],
  ['folders', 'Ticket docs', ['docs/tickets/', 'docs/reports/', 'docs/specs/']],
  ['folders', 'Evidence', ['evidence/']],
  ['folders', 'Retro', ['docs/retro*', 'docs/retrospectives/', 'retro/']],
  ['folders', 'Gotchas', ['docs/gotchas/', 'docs/delivery/gotchas/']],
];

// A pattern is a path, a folder ("dir/") or a path whose last segment has "*".
export function findPaths(cwd, patterns) {
  const found = [];
  for (const pattern of patterns) {
    const isDir = pattern.endsWith('/');
    const clean = isDir ? pattern.slice(0, -1) : pattern;
    const dir = path.posix.dirname(clean);
    const base = path.posix.basename(clean);
    if (!base.includes('*')) {
      const full = path.join(cwd, clean);
      if (existsSync(full) && (!isDir || statSync(full).isDirectory())) found.push(isDir ? `${clean}/` : clean);
      continue;
    }
    // why: docs names vary in case (docs/11-NAMING_CONVENTIONS.md); a wildcard is a search, so it ignores case.
    const regex = new RegExp(`^${base.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 'i');
    let entries = [];
    try {
      entries = readdirSync(path.join(cwd, dir), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) if (regex.test(entry.name)) found.push(posix(path.join(dir, entry.name)) + (entry.isDirectory() ? '/' : ''));
  }
  return [...new Set(found)].map(file => file.replace(/^\.\//, ''));
}

const readJson = file => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const LOCKFILES = [
  ['pnpm-lock.yaml', 'pnpm', 'pnpm'],
  ['yarn.lock', 'yarn', 'yarn'],
  ['bun.lockb', 'bun', 'bun run'],
  ['bun.lock', 'bun', 'bun run'],
  ['package-lock.json', 'npm', 'npm run'],
  ['poetry.lock', 'poetry', 'poetry run'],
  ['uv.lock', 'uv', 'uv run'],
];
const DESTRUCTIVE = /(seed|deploy|release|publish|db:|migrat|reset|drop|destroy|prune)/i;
const STEP_OF_SCRIPT = [
  ['lint', /^lint$/],
  ['format', /^(format|prettier|fmt)$/],
  ['typecheck', /^(typecheck|type-check|tsc|types)$/],
  ['test', /^test$/],
  ['e2e', /^(test:)?e2e$/],
  ['dev', /^(dev|start)$/],
  ['install', /^install$/],
];

export function packageInfo(cwd) {
  const pkg = readJson(path.join(cwd, 'package.json'));
  const lock = LOCKFILES.find(([file]) => existsSync(path.join(cwd, file)));
  const manager = lock ? { name: lock[1], run: lock[2], lockfile: lock[0] } : pkg ? { name: 'npm', run: 'npm run', lockfile: null } : null;
  const scripts = pkg?.scripts ?? {};
  const steps = {};
  const referenceOnly = [];
  for (const name of Object.keys(scripts)) {
    if (DESTRUCTIVE.test(name)) referenceOnly.push(name);
    const step = STEP_OF_SCRIPT.find(([, regex]) => regex.test(name))?.[0];
    if (step && !steps[step]) steps[step] = `${manager?.run ?? 'npm run'} ${name}`;
  }
  const deps = Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies, ...pkg?.peerDependencies });
  return { manager, scripts, steps, referenceOnly, deps };
}

const CAPABILITY_SIGNALS = {
  i18n: { deps: [/^(next-intl|i18next|react-i18next|vue-i18n|react-intl|@lingui\/)/], paths: ['locales/', 'lang/', 'src/locales/', 'src/lang/', 'public/locales/', 'src/i18n/', 'messages/'] },
  boundaries: { deps: [/^(dependency-cruiser|eslint-plugin-boundaries|@nx\/enforce-module-boundaries)$/], paths: ['.dependency-cruiser.js', '.dependency-cruiser.cjs', 'nx.json'] },
  'scoped-typecheck': { deps: [/^typescript$/, /^mypy$/, /^pyright$/], paths: ['tsconfig.json', 'mypy.ini', 'pyrightconfig.json', 'go.mod'] },
  'related-tests': { deps: [/^(jest|vitest)$/], paths: ['jest.config.*', 'vitest.config.*', 'pytest.ini'] },
  'api-contract': { deps: [], paths: ['openapi.*', 'swagger.*', 'docs/openapi.*', 'api/openapi.*'] },
  'design-assets': { deps: [/^(iconsax-react|lucide-react|@tabler\/icons|react-icons|@heroicons\/)/], paths: ['src/assets/icons/', 'public/icons/'] },
  e2e: { deps: [/^(@playwright\/test|playwright|cypress)$/], paths: ['playwright.config.*', 'cypress.config.*'] },
  a11y: { deps: [/^@axe-core\//, /^(axe-core|jest-axe|cypress-axe)$/], paths: [] },
  visual: { deps: [/^(chromatic|@percy\/)/, /^storybook$/], paths: [] },
};

export function capabilitySignals(cwd, deps) {
  const result = {};
  for (const [name, { deps: patterns, paths }] of Object.entries(CAPABILITY_SIGNALS)) {
    const signals = [...deps.filter(dep => patterns.some(regex => regex.test(dep))).map(dep => `dependency ${dep}`), ...findPaths(cwd, paths)];
    if (signals.length) result[name] = signals;
  }
  const envNames = findPaths(cwd, ['.env', '.env.*']).flatMap(file => {
    const text = existsSync(path.join(cwd, file)) ? readFileSync(path.join(cwd, file), 'utf8') : '';
    return [...text.matchAll(/^\s*(?:export\s+)?([A-Z0-9_]*(?:API|BACKEND|BASE)_?URL[A-Z0-9_]*)\s*=/gm)].map(match => `${file}: ${match[1]}`);
  });
  if (envNames.length) result['real-api'] = envNames;
  const mcp = readJson(path.join(cwd, '.mcp.json'));
  const servers = Object.keys(mcp?.mcpServers ?? mcp?.servers ?? {});
  const docServers = servers.filter(name => /confluence|atlassian|notion|google|gdrive|docs/i.test(name));
  if (docServers.length) result['doc-source'] = docServers.map(name => `mcp server ${name}`);
  return result;
}

export function gitInfo(cwd) {
  const subjects = git(['log', '-30', '--format=%s'], { cwd, allowFail: true }).out.split(/\r?\n/).filter(Boolean);
  const counts = {};
  for (const subject of subjects) {
    const prefix = /\b([A-Z][A-Z0-9]+)-\d+\b/.exec(subject)?.[1];
    if (prefix) counts[prefix] = (counts[prefix] ?? 0) + 1;
  }
  const prefixes = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([prefix]) => prefix);
  const originHead = git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd, allowFail: true }).out.replace(/^origin\//, '');
  const branches = git(['branch', '-a', '--format=%(refname:short)'], { cwd, allowFail: true }).out.split(/\r?\n/).filter(Boolean).slice(0, 30);
  return {
    defaultBranch: originHead || git(['branch', '--show-current'], { cwd, allowFail: true }).out || null,
    keyPatternGuess: prefixes.length ? `(?:${prefixes.join('|')})-\\d+` : null,
    recentSubjects: subjects.slice(0, 10),
    branches,
  };
}

// .gitignore lines that would hide what ADR 0005 commits.
export function ignoredDeliveryPaths(cwd, config) {
  const file = path.join(cwd, '.gitignore');
  if (!existsSync(file)) return [];
  const watched = [config.paths.state, config.paths.evidence, config.paths.tickets].map(entry => entry.replace(/\/$/, ''));
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#') && !line.startsWith('!'))
    .filter(line => watched.includes(line.replace(/^\//, '').replace(/\/(\*\*?)?$/, '')));
}

export function existingHooks(cwd) {
  const manager = hookManager(cwd);
  let gitHooks = [];
  if (manager.dir) {
    try {
      gitHooks = readdirSync(path.join(cwd, manager.dir)).filter(name => !name.endsWith('.sample') && !name.startsWith('.') && name !== '_');
    } catch {
      gitHooks = [];
    }
  }
  const claude = readJson(path.join(cwd, '.claude', 'settings.json'))?.hooks ?? {};
  const claudeHooks = Object.entries(claude).flatMap(([event, groups]) => groups.flatMap(group => (group.hooks ?? []).map(hook => `${event}${group.matcher ? `(${group.matcher})` : ''}: ${hook.command}`)));
  return { manager, gitHooks: gitHooks.map(name => `${manager.dir}/${name}`), claudeHooks, codexHooks: existsSync(path.join(cwd, '.codex', 'hooks.json')) };
}

export function scanProject({ cwd = process.cwd(), agentsOnMachine = AGENTS.filter(onPath) } = {}) {
  const { exists, config } = loadConfig(cwd);
  const pkg = packageInfo(cwd);
  const version = /^version:\s*(\S+)/m.exec(readFileSync(path.join(SKILL_ROOT, 'SKILL.md'), 'utf8'))?.[1] ?? null;
  return {
    skillVersion: version,
    configExists: exists,
    agentsOnMachine,
    checklist: CHECKLIST.map(([area, item, patterns]) => ({ area, item, found: findPaths(cwd, patterns) })),
    packageManager: pkg.manager,
    commandGuesses: pkg.steps,
    scripts: pkg.scripts,
    referenceOnly: pkg.referenceOnly,
    capabilities: capabilitySignals(cwd, pkg.deps),
    git: gitInfo(cwd),
    hooks: existingHooks(cwd),
    ignoredDeliveryPaths: ignoredDeliveryPaths(cwd, config),
    instructionBlocks: Object.fromEntries(Object.entries(AGENT_FILES).map(([agent, file]) => [agent, blockStatus(cwd, file)])),
  };
}

export function scanSummary(scan) {
  const lines = [`SCAN delivering-tickets ${scan.skillVersion ?? '?'}; config ${scan.configExists ? 'exists (re-onboarding: show differences only)' : 'missing'}`];
  lines.push(`AGENTS on this machine: ${scan.agentsOnMachine.join(', ') || 'none on PATH'}`);
  for (const entry of scan.checklist) lines.push(`${entry.found.length ? 'FOUND' : 'NONE '} [${entry.area}] ${entry.item}${entry.found.length ? `: ${entry.found.join(', ')}` : ''}`);
  if (scan.packageManager) lines.push(`PACKAGE MANAGER ${scan.packageManager.name} (${scan.packageManager.run})`);
  for (const [step, command] of Object.entries(scan.commandGuesses)) lines.push(`COMMAND ${step}: ${command} (guess, confirm)`);
  if (scan.referenceOnly.length) lines.push(`REFERENCE ONLY (never run without permission): ${scan.referenceOnly.join(', ')}`);
  for (const [name, signals] of Object.entries(scan.capabilities)) lines.push(`CAPABILITY ${name}: ${signals.join('; ')}`);
  lines.push(`GIT default ${scan.git.defaultBranch ?? '?'}; key ${scan.git.keyPatternGuess ?? 'no key in recent subjects'}`);
  lines.push(`HOOK MANAGER ${scan.hooks.manager.name}; git hooks: ${scan.hooks.gitHooks.join(', ') || 'none'}; claude hooks: ${scan.hooks.claudeHooks.length}`);
  for (const line of scan.ignoredDeliveryPaths) lines.push(`GITIGNORE hides ${line} (ADR 0005 commits it): propose removing`);
  for (const [agent, status] of Object.entries(scan.instructionBlocks)) lines.push(`BLOCK ${agent} ${AGENT_FILES[agent]}: ${status}`);
  return lines;
}

export function blockStatus(cwd, file) {
  const full = path.join(cwd, file);
  if (!existsSync(full)) return 'file missing';
  const text = readFileSync(full, 'utf8');
  return text.includes(BLOCK_START) && text.includes(BLOCK_END) ? 'block present' : 'no block';
}

export function renderBlock({ agent, config, skillRoot = SKILL_ROOT }) {
  const template = readFileSync(path.join(skillRoot, 'templates', 'agent-block.md'), 'utf8');
  return fillCommand(template, {
    invocation: INVOCATION[agent],
    state: config.paths.state,
    tickets: config.paths.tickets,
    evidence: config.paths.evidence,
    gotchas: config.paths.gotchas.replace(/\/$/, ''),
    adapters: `\`reference/agents/${agent}.md\``,
  }).trim();
}

export function upsertBlock(text, block) {
  const start = text.indexOf(BLOCK_START);
  const end = text.indexOf(BLOCK_END);
  if (start !== -1 && end > start) return text.slice(0, start) + block + text.slice(end + BLOCK_END.length);
  return `${text.replace(/\s*$/, '')}${text.trim() ? '\n\n' : ''}${block}\n`;
}

export function writeBlocks({ cwd = process.cwd(), config, create = false, skillRoot = SKILL_ROOT }) {
  const lines = [];
  for (const agent of config.agents) {
    const file = AGENT_FILES[agent];
    if (!file) {
      lines.push(`SKIP unknown agent ${agent}`);
      continue;
    }
    const full = path.join(cwd, file);
    if (!existsSync(full) && !create) {
      lines.push(`MISSING ${file}: not created (rerun with --create after the user approves)`);
      continue;
    }
    const before = existsSync(full) ? readFileSync(full, 'utf8') : '';
    const after = upsertBlock(before, renderBlock({ agent, config, skillRoot }));
    if (after === before) lines.push(`SAME ${file}`);
    else {
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, after);
      lines.push(`${before ? 'UPDATED' : 'CREATED'} ${file}`);
    }
  }
  return lines;
}

const RUNNERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);

// Whether a configured command can start: its package script, local binary, file or program exists. It is not run.
export function commandResolves(command, { cwd, scripts, onPathCheck = onPath, skillRoot = SKILL_ROOT }) {
  const filled = fillCommand(command, { skill: posix(skillRoot) });
  const tokens = filled.match(/"[^"]*"|\S+/g)?.map(token => token.replace(/^"|"$/g, '')) ?? [];
  const [program, ...rest] = tokens.filter(token => !/^\w+=/.test(token));
  if (!program) return { ok: false, why: 'empty command' };
  const localBin = name => existsSync(path.join(cwd, 'node_modules', '.bin', name));
  if (RUNNERS.has(program)) {
    const args = rest.filter(token => !token.startsWith('-'));
    const name = ['run', 'run-script'].includes(args[0]) ? args[1] : args[0];
    if (!name || ['test', 'install', 'exec', 'dlx', 'x'].includes(name)) return { ok: true, why: `${program} ${name ?? ''}`.trim() };
    if (scripts[name] !== undefined) return { ok: true, why: `script ${name}` };
    if (program !== 'npm' && localBin(name)) return { ok: true, why: `binary ${name}` };
    return { ok: false, why: `no package script or binary "${name}"` };
  }
  if (program === 'npx') {
    const name = rest.find(token => !token.startsWith('-'));
    return localBin(name) || onPathCheck(name) ? { ok: true, why: `binary ${name}` } : { ok: false, why: `${name} not installed (npx would download it)` };
  }
  if (program === 'node' || program === 'python' || program === 'python3') {
    const file = rest.find(token => !token.startsWith('-'));
    if (!file || /^\{\w+\}$/.test(file)) return { ok: true, why: program };
    return existsSync(path.resolve(cwd, file)) ? { ok: true, why: `file ${file}` } : { ok: false, why: `file ${file} not found` };
  }
  return onPathCheck(program) ? { ok: true, why: `program ${program}` } : { ok: false, why: `${program} not on PATH` };
}

export function verifyProject({ cwd = process.cwd(), onPathCheck = onPath, skillRoot = SKILL_ROOT } = {}) {
  const lines = [];
  let failures = 0;
  const bad = line => {
    failures++;
    lines.push(`FAIL ${line}`);
  };
  const { exists, config, raw } = loadConfig(cwd);
  if (!exists) return { lines: [`FAIL no ${CONFIG_FILE}`, 'ONBOARD VERIFY RED (1)'], failures: 1 };
  const problems = configProblems(raw);
  if (problems.length) problems.forEach(problem => bad(`config ${problem}`));
  else lines.push('OK config matches the schema');

  const { scripts } = packageInfo(cwd);
  for (const [name, command] of Object.entries(config.commands)) {
    const result = commandResolves(command, { cwd, scripts, onPathCheck, skillRoot });
    if (result.ok) lines.push(`OK command ${name} (${result.why})`);
    else bad(`command ${name}: ${result.why}`);
  }
  for (const [name, capability] of Object.entries(config.capabilities)) {
    if (!capability?.enabled || !capability.check) continue;
    const result = commandResolves(capability.check, { cwd, scripts, onPathCheck, skillRoot });
    if (result.ok) lines.push(`OK capability ${name} check (${result.why})`);
    else bad(`capability ${name} check: ${result.why}`);
  }

  const plan = planHooks({ cwd, config, guards: config.guards.gitHooks, skillRoot });
  for (const action of plan.actions) {
    if (action.kind === 'copy' && action.status === 'new') bad(`hook file ${action.to} missing (install-hooks.mjs --write)`);
    if (action.kind === 'wire') {
      if (action.status === 'wired') lines.push(`OK hook ${action.target}`);
      else bad(`hook ${action.target} does not run ${plan.hooksDir}/git/${path.basename(action.target)}.mjs`);
    }
    if (action.kind === 'manual') {
      const text = existsSync(path.join(cwd, action.target)) ? readFileSync(path.join(cwd, action.target), 'utf8') : '';
      for (const hook of config.guards.gitHooks) {
        if (text.includes(`${plan.hooksDir}/git/${hook}.mjs`)) lines.push(`OK hook ${hook} in ${action.target}`);
        else bad(`hook ${hook} not wired in ${action.target}`);
      }
    }
  }

  for (const agent of config.agents) {
    const status = blockStatus(cwd, AGENT_FILES[agent] ?? '');
    if (status === 'block present') lines.push(`OK block ${AGENT_FILES[agent]}`);
    else bad(`block ${agent} ${AGENT_FILES[agent] ?? '?'}: ${status} (onboard.mjs --write-blocks)`);
  }
  for (const line of ignoredDeliveryPaths(cwd, config)) bad(`.gitignore hides ${line} (ADR 0005: committed)`);
  if (existsSync(path.join(cwd, config.paths.onboarding))) lines.push(`OK ${config.paths.onboarding}`);
  else bad(`${config.paths.onboarding} missing (templates/onboarding.md)`);

  lines.push(failures ? `ONBOARD VERIFY RED (${failures})` : 'ONBOARD VERIFY OK');
  return { lines, failures };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['scan', 'verify', 'write-blocks', 'create'] });
  if (args.scan) {
    const scan = scanProject();
    console.log(JSON.stringify(scan, null, 2));
    for (const line of scanSummary(scan)) console.error(line);
  } else if (args['write-blocks']) {
    const { exists, config } = loadConfig();
    if (!exists) fail(`no ${CONFIG_FILE}: write the config first`);
    for (const line of writeBlocks({ config, create: args.create })) console.log(line);
  } else if (args.verify) {
    const { lines, failures } = verifyProject();
    for (const line of lines) console.log(line);
    process.exit(failures ? 1 : 0);
  } else {
    fail('Usage: onboard.mjs --scan | --write-blocks [--create] | --verify');
  }
}
