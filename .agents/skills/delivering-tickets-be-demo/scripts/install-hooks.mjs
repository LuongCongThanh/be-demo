// Copies the skill's hook templates into the project and wires them to its hook manager (ADR 0003). Run from the
// project root:
//   node <skill>/scripts/install-hooks.mjs [--guards commit-msg,pre-commit,pre-push] [--agent-hooks claude]   # plan only
//   node <skill>/scripts/install-hooks.mjs ... --write            # after the user approved the plan
//   node <skill>/scripts/install-hooks.mjs ... --write --merge    # also add next to an overlapping project hook
// The copies belong to the project from then on: a copy that differs from the template is never overwritten.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, splitList } from './lib/args.mjs';
import { loadConfig, posix } from './lib/config.mjs';
import { git } from './lib/git.mjs';
import { fail, isMain, SKILL_ROOT } from './lib/main.mjs';

export const GIT_HOOKS = ['commit-msg', 'pre-commit', 'pre-push'];
export const AGENT_HOOKS = { claude: ['track-edits.mjs', 'verify-on-stop.mjs', 'edited-files.mjs'] };
const HOOK_ARGS = { 'commit-msg': ' "$1"', 'pre-commit': '', 'pre-push': ' "$@"' };
const CLAUDE_EVENTS = [
  { event: 'PostToolUse', matcher: 'Edit|Write|MultiEdit', script: 'track-edits.mjs', timeout: 10 },
  { event: 'Stop', script: 'verify-on-stop.mjs', timeout: 600 },
];

const read = file => (existsSync(file) ? readFileSync(file, 'utf8') : null);
const sameText = (a, b) => a.replace(/\r\n/g, '\n') === b.replace(/\r\n/g, '\n');

// Which hook manager runs the project's git hooks: husky, lefthook, pre-commit, or plain git hooks.
export function hookManager(cwd) {
  if (existsSync(path.join(cwd, '.husky'))) return { name: 'husky', dir: '.husky' };
  const lefthook = ['lefthook.yml', '.lefthook.yml', 'lefthook.yaml'].find(file => existsSync(path.join(cwd, file)));
  if (lefthook) return { name: 'lefthook', file: lefthook };
  if (existsSync(path.join(cwd, '.pre-commit-config.yaml'))) return { name: 'pre-commit', file: '.pre-commit-config.yaml' };
  const custom = git(['config', 'core.hooksPath'], { cwd, allowFail: true }).out;
  const dir = custom || git(['rev-parse', '--git-path', 'hooks'], { cwd, allowFail: true }).out || '.git/hooks';
  return { name: 'git', dir: posix(path.relative(cwd, path.resolve(cwd, dir))) };
}

export const hookLine = (hooksDir, hook) => `node "${hooksDir}/git/${hook}.mjs"${HOOK_ARGS[hook]}`;

function manualSnippet(manager, hooksDir, hooks) {
  if (manager.name === 'lefthook') {
    return hooks.map(hook => `${hook}:\n  commands:\n    delivery-${hook}:\n      run: ${hookLine(hooksDir, hook).replace('"$1"', '{1}').replace(' "$@"', '')}`).join('\n');
  }
  return [
    'repos:',
    '  - repo: local',
    '    hooks:',
    ...hooks.map(hook => `      - id: delivery-${hook}\n        name: delivery ${hook}\n        entry: node ${hooksDir}/git/${hook}.mjs\n        language: system\n        stages: [${hook}]\n        pass_filenames: false`),
  ].join('\n');
}

export function planHooks({ cwd = process.cwd(), config, guards = GIT_HOOKS, agentHooks = [], skillRoot = SKILL_ROOT }) {
  const hooksDir = posix(config.paths.hooks);
  const actions = [];
  const copy = (group, name) => {
    const from = path.join(skillRoot, 'hook-templates', group, name);
    const to = `${hooksDir}/${group}/${name}`;
    const current = read(path.join(cwd, to));
    let status = 'new';
    if (current !== null) status = sameText(current, readFileSync(from, 'utf8')) ? 'same' : 'differs';
    actions.push({ kind: 'copy', from, to, status });
  };
  if (guards.length) for (const name of ['rules.mjs', ...guards.map(hook => `${hook}.mjs`)]) copy('git', name);

  const manager = hookManager(cwd);
  if (guards.length && (manager.name === 'lefthook' || manager.name === 'pre-commit')) {
    actions.push({ kind: 'manual', target: manager.file, snippet: manualSnippet(manager, hooksDir, guards) });
  } else {
    for (const hook of guards) {
      const target = `${manager.dir}/${hook}`;
      const current = read(path.join(cwd, target));
      const line = hookLine(hooksDir, hook);
      let status = 'new';
      if (current !== null) status = current.includes(`${hooksDir}/git/${hook}.mjs`) ? 'wired' : 'overlap';
      actions.push({ kind: 'wire', manager: manager.name, target, line, status, existing: current });
    }
  }

  for (const agent of agentHooks) {
    if (!AGENT_HOOKS[agent]) {
      actions.push({ kind: 'skip', target: agent, reason: `${agent} agent hooks are not supported (guards run as git hooks, ADR 0003)` });
      continue;
    }
    for (const name of AGENT_HOOKS[agent]) copy(agent, name);
    const settingsFile = '.claude/settings.json';
    const settings = JSON.parse(read(path.join(cwd, settingsFile)) ?? '{}');
    for (const { event, matcher, script, timeout } of CLAUDE_EVENTS) {
      const command = `node "$CLAUDE_PROJECT_DIR/${hooksDir}/claude/${script}"`;
      const groups = settings.hooks?.[event] ?? [];
      const commands = groups.flatMap(group => (group.hooks ?? []).map(hook => hook.command ?? ''));
      let status = 'new';
      if (commands.some(text => text.includes(`${hooksDir}/claude/${script}`))) status = 'wired';
      else if (commands.length) status = 'overlap';
      actions.push({ kind: 'settings', target: settingsFile, event, matcher, command, timeout, status, existing: commands });
    }
  }
  return { hooksDir, manager, actions };
}

function writeFile(cwd, file, text, mode) {
  const full = path.join(cwd, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, text);
  if (mode) chmodSync(full, mode);
}

function addSettingsEntry(cwd, action) {
  const full = path.join(cwd, action.target);
  const settings = JSON.parse(read(full) ?? '{}');
  settings.hooks ??= {};
  settings.hooks[action.event] ??= [];
  const entry = { hooks: [{ type: 'command', command: action.command, timeout: action.timeout }] };
  if (action.matcher) entry.matcher = action.matcher;
  settings.hooks[action.event].push(entry);
  writeFile(cwd, action.target, `${JSON.stringify(settings, null, 2)}\n`);
}

// Applies the plan (write) or describes it; returns the lines to print.
export function applyHooks(plan, { cwd = process.cwd(), write = false, merge = false } = {}) {
  const lines = [];
  let written = 0;
  let pending = 0;
  for (const action of plan.actions) {
    if (action.kind === 'copy') {
      if (action.status === 'same') lines.push(`SAME ${action.to}`);
      else if (action.status === 'differs') lines.push(`KEEP ${action.to} (project-owned, differs from the template: compare by hand)`);
      else {
        if (write) writeFile(cwd, action.to, readFileSync(action.from, 'utf8'));
        lines.push(`${write ? 'COPIED' : 'COPY'} ${posix(path.relative(SKILL_ROOT, action.from))} → ${action.to}`);
        written += write ? 1 : 0;
      }
    } else if (action.kind === 'wire') {
      if (action.status === 'wired') lines.push(`WIRED ${action.target}`);
      else if (action.status === 'new') {
        if (write) writeFile(cwd, action.target, `#!/usr/bin/env sh\n${action.line}\n`, 0o755);
        lines.push(`${write ? 'CREATED' : 'CREATE'} ${action.target} (${action.manager}): ${action.line}`);
        written += write ? 1 : 0;
      } else if (merge) {
        if (write) writeFile(cwd, action.target, `${action.existing.replace(/\s*$/, '\n')}${action.line}\n`, 0o755);
        lines.push(`${write ? 'APPENDED' : 'APPEND'} to ${action.target}: ${action.line}`);
        written += write ? 1 : 0;
      } else {
        pending++;
        lines.push(`OVERLAP ${action.target}: the project already has this hook. Compare it with hook-templates/git/${path.basename(action.target)}.mjs; to add the skill's check next to it: --merge`);
      }
    } else if (action.kind === 'settings') {
      const what = `${action.target} ${action.event}`;
      if (action.status === 'wired') lines.push(`WIRED ${what}`);
      else if (action.status === 'new' || merge) {
        if (write) addSettingsEntry(cwd, action);
        lines.push(`${write ? 'ADDED' : 'ADD'} ${what}: ${action.command}`);
        written += write ? 1 : 0;
      } else {
        pending++;
        lines.push(`OVERLAP ${what}: the project already runs ${action.existing.join(' | ')}. Compare; to add the skill's hook next to it: --merge`);
      }
    } else if (action.kind === 'manual') {
      pending++;
      lines.push(`MANUAL ${action.target}: the project's hook manager config is edited by hand (after approval). Add:`, action.snippet);
    } else {
      lines.push(`SKIP ${action.reason}`);
    }
  }
  if (plan.manager.name === 'git' && plan.actions.some(action => action.kind === 'wire' && action.status !== 'wired')) {
    lines.push(`NOTE ${plan.manager.dir} is not committed: every clone runs install-hooks again (or adopt a hook manager)`);
  }
  if (!write) lines.push('PLAN only: nothing written. Rerun with --write after the user approves.');
  else lines.push(pending ? `HOOKS PARTIAL (${written} written, ${pending} need a decision)` : `HOOKS DONE (${written} written)`);
  return { lines, written, pending };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['write', 'merge'] });
  const { config } = loadConfig();
  const guards = args.guards === undefined ? config.guards.gitHooks : splitList(args.guards);
  const unknown = guards.filter(hook => !GIT_HOOKS.includes(hook));
  if (unknown.length) fail(`unknown git hook(s): ${unknown.join(', ')} (known: ${GIT_HOOKS.join(', ')})`);
  const plan = planHooks({ config, guards, agentHooks: splitList(args['agent-hooks']) });
  const { lines } = applyHooks(plan, { write: args.write, merge: args.merge });
  for (const line of lines) console.log(line);
}
