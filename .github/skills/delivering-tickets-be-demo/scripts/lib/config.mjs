// Loads delivery.config.json from the project root and resolves every path the scripts use.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const CONFIG_FILE = 'delivery.config.json';

export const DEFAULT_CONFIG = {
  language: 'vi',
  agents: [],
  git: {
    baseBranch: 'main',
    protectedBranches: ['main', 'master'],
    branchPattern: '^(feat|fix|refactor|chore|hotfix|docs|test|ci)/[A-Za-z0-9._-]+$',
    keyPattern: '[A-Z][A-Z0-9]+-\\d+',
    commitFormat: '<KEY>: <description>',
    exemptSubjectPattern: '^(Merge |Revert |fixup! |squash! |amend! )',
    commitLanguage: 'en',
    flow: 'push',
    environments: {},
  },
  commands: {},
  testFilePattern: String.raw`(\.|_)(test|spec)\.[cm]?[jt]sx?$|(^|/)test_[^/]+\.py$|_test\.(py|go)$`,
  e2ePaths: ['e2e/'],
  sharedPaths: [],
  localePaths: [],
  capabilities: {},
  projectScripts: [],
  paths: {
    state: '.delivery',
    tickets: 'docs/tickets',
    evidence: 'evidence',
    gotchas: 'docs/delivery/gotchas',
    retro: 'docs/delivery/retro',
    retroQueue: '.delivery/retro-queue.md',
    adr: 'docs/adr',
    hooks: '.delivery/hooks',
    onboarding: 'docs/delivery/onboarding.md',
  },
  glossaryPath: 'GLOSSARY.md',
  docs: {},
  evidence: { media: false, maxFileMB: 5 },
  retro: { every: 7 },
  docLimits: { spec: 8192, plan: 8192, report: 10240 },
  gate: { timeoutMs: 900000, typecheckOnSlice: false },
  guards: {
    forbiddenTestPatterns: [String.raw`\b(it|test|describe)\.(only|skip)\(`, String.raw`\bx(it|describe)\(`],
    secretPaths: ['.env', '.env.*', '**/.auth/**', '**/*.pem', '**/*.key'],
    generatedPaths: [],
    attributionPatterns: ['\\bclaude\\b', '\\banthropic\\b', 'generated with', 'co-authored-by:.*\\b(copilot|cursor|openai|chatgpt|gemini|codex|claude)\\b', '🤖'],
    gitHooks: ['commit-msg', 'pre-commit', 'pre-push'],
  },
  companions: { roots: {} },
};

const isPlainObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);

export function mergeConfig(base, override) {
  if (!isPlainObject(override)) return override === undefined ? base : override;
  const merged = { ...base };
  for (const [name, value] of Object.entries(override)) {
    merged[name] = isPlainObject(value) && isPlainObject(base?.[name]) ? mergeConfig(base[name], value) : value;
  }
  return merged;
}

export function loadConfig(cwd = process.cwd()) {
  const file = path.join(cwd, CONFIG_FILE);
  if (!existsSync(file)) return { exists: false, file, config: DEFAULT_CONFIG };
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  return { exists: true, file, raw, config: mergeConfig(DEFAULT_CONFIG, raw) };
}

export const posix = file => file.split(path.sep).join('/');
export const keyDir = key => key.toLowerCase();

export const stateDir = (config, key) => posix(path.join(config.paths.state, keyDir(key)));
export const statePath = (config, key) => `${stateDir(config, key)}/state.json`;
export const logsDir = (config, key) => `${stateDir(config, key)}/logs`;
export const ticketDir = (config, key) => posix(path.join(config.paths.tickets, key));
export const ticketDoc = (config, key, kind) => `${ticketDir(config, key)}/${key}-${kind}.md`;
export const evidenceDir = (config, key) => posix(path.join(config.paths.evidence, key));

export const capabilityOn = (config, name) => config.capabilities?.[name]?.enabled === true;

const quote = file => `"${file.replace(/"/g, '\\"')}"`;

// why: commands are written once in the config with placeholders, so no script hard-codes yarn, npm, jest or pytest.
export function fillCommand(template, values = {}) {
  return template.replace(/\{(\w+)\}/g, (match, name) => {
    const value = values[name];
    if (value === undefined) return match;
    return Array.isArray(value) ? value.map(quote).join(' ') : String(value);
  });
}

export const testFileRegex = config => new RegExp(config.testFilePattern);
export const isTestFile = (config, file) => testFileRegex(config).test(posix(file));
export const isE2eFile = (config, file) => config.e2ePaths.some(prefix => posix(file).startsWith(prefix));
