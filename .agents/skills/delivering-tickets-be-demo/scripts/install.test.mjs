import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { collectionInstalls, companionPlan, installPlan, makeLink, newCollectionSkills, skillVisibility } from './install.mjs';
import { companionNames } from './lib/companions.mjs';
import { SKILL_ROOT } from './lib/main.mjs';

function fakeHome({ npx = [], npxDirs = ['.agents/skills'], plugins = {} } = {}) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'dt-home-'));
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
    writeFileSync(path.join(home, file), text);
  };
  const skills = Object.fromEntries(npx.map(name => [name, { source: 'mattpocock/skills', skillPath: `skills/x/${name}/SKILL.md` }]));
  skills['other-skill'] = { source: 'someone/else' };
  write('.agents/.skill-lock.json', JSON.stringify({ skills }));
  for (const dir of npxDirs) for (const name of npx) write(`${dir}/${name}/SKILL.md`, `---\nname: ${name}\n---\n`);
  if (plugins.claude) write('.claude/plugins/installed_plugins.json', JSON.stringify({ plugins: { [plugins.claude]: [] } }));
  if (plugins.copilot) mkdirSync(path.join(home, '.copilot/installed-plugins/mattpocock'), { recursive: true });
  return { home, cleanup: () => rmSync(home, { recursive: true, force: true }) };
}

test('skillVisibility: missing links, a link to this skill, and a conflicting folder', () => {
  const { home, cleanup } = fakeHome();
  const skillRoot = mkdtempSync(path.join(os.tmpdir(), 'dt-skill-'));
  let items = skillVisibility({ home, skillRoot });
  assert.deepEqual(items.map(item => item.status), ['missing', 'missing', 'missing']);

  makeLink(items[0]);
  makeLink(items[1]);
  items = skillVisibility({ home, skillRoot });
  assert.deepEqual(items.map(item => item.status), ['ok', 'ok', 'ok']);

  const other = fakeHome();
  mkdirSync(path.join(other.home, '.claude/skills/delivering-tickets'), { recursive: true });
  assert.equal(skillVisibility({ home: other.home, skillRoot })[0].status, 'conflict');
  other.cleanup();
  cleanup();
  rmSync(skillRoot, { recursive: true, force: true });
});

test('a skill folder inside ~/.agents/skills is visible to Codex and Copilot without a link', () => {
  const { home, cleanup } = fakeHome();
  const skillRoot = path.join(home, '.agents/skills/delivering-tickets');
  mkdirSync(skillRoot, { recursive: true });
  const [claude, codex, copilot] = skillVisibility({ home, skillRoot });
  assert.equal(claude.status, 'missing');
  assert.equal(codex.status, 'ok');
  assert.equal(copilot.status, 'ok');
  cleanup();
});

test('companionPlan updates npx copies once, installs for agents without them, and reports plugin duplicates', () => {
  const both = fakeHome({ npx: ['grilling', 'tdd'], npxDirs: ['.agents/skills', '.claude/skills'], plugins: { claude: 'mattpocock-skills@mattpocock', copilot: true } });
  assert.deepEqual(collectionInstalls(both.home).npx, ['grilling', 'tdd']);
  const plan = companionPlan({ agents: ['claude', 'codex', 'copilot'], home: both.home });
  assert.deepEqual(plan.commands, ['npx -y skills update']);
  assert.equal(plan.lines.length, 2);
  assert.match(plan.lines[0], /^DUPLICATE claude: .*mattpocock-skills@mattpocock/);
  assert.match(plan.lines[1], /^DUPLICATE copilot: /);
  both.cleanup();

  const codexOnly = fakeHome({ npx: ['grilling'] });
  const partial = companionPlan({ agents: ['claude', 'codex'], home: codexOnly.home });
  assert.deepEqual(partial.commands, ['npx -y skills update', 'npx -y skills add mattpocock/skills -g -a claude-code -y']);
  codexOnly.cleanup();

  const empty = fakeHome();
  assert.deepEqual(companionPlan({ agents: ['codex', 'copilot'], home: empty.home }).commands, ['npx -y skills add mattpocock/skills -g -a codex -a github-copilot -y']);
  empty.cleanup();
});

test('newCollectionSkills lists only skills neither mapped nor reviewed', () => {
  assert.deepEqual(newCollectionSkills({ installed: ['grilling', 'tdd', 'ask-matt', 'retro', 'brand-new'] }), ['brand-new']);
  assert.ok(companionNames(SKILL_ROOT).includes('setup-matt-pocock-skills'));
  assert.ok(companionNames(SKILL_ROOT).includes('retro'));
});

test('project scope links under the project and installs companions there only when none are found', () => {
  const { home, cleanup } = fakeHome();
  const project = mkdtempSync(path.join(os.tmpdir(), 'dt-project-'));
  const skillRoot = path.join(project, '.agents/skills/delivering-tickets');
  mkdirSync(path.join(skillRoot, 'reference'), { recursive: true });
  writeFileSync(path.join(skillRoot, 'reference/companion-skills.md'), '| Skill | Phase |\n| --- | --- |\n| `grilling` | 1 |\n');

  const plan = installPlan({ home, agents: ['claude', 'codex'], skillRoot, project });
  assert.ok(plan.lines.includes('SKILL OK codex'));
  assert.deepEqual(plan.links.map(link => link.link), [path.join(project, '.claude/skills/delivering-tickets')]);
  assert.deepEqual(plan.commands, ['npx -y skills add mattpocock/skills -a claude-code -a codex -y']);

  // a user-level copy of the companions is enough for that agent
  mkdirSync(path.join(home, '.agents/skills/grilling'), { recursive: true });
  writeFileSync(path.join(home, '.agents/skills/grilling/SKILL.md'), '---\nname: grilling\n---\n');
  assert.deepEqual(installPlan({ home, agents: ['claude', 'codex'], skillRoot, project }).commands, ['npx -y skills add mattpocock/skills -a claude-code -y']);
  cleanup();
  rmSync(project, { recursive: true, force: true });
});

test('installPlan reports missing links and companions per agent', () => {
  const { home, cleanup } = fakeHome({ npx: companionNames(SKILL_ROOT), npxDirs: ['.agents/skills'] });
  const skillRoot = path.join(home, '.agents/skills/delivering-tickets');
  mkdirSync(skillRoot, { recursive: true });
  writeFileSync(path.join(skillRoot, 'SKILL.md'), '---\nname: delivering-tickets\n---\n');
  mkdirSync(path.join(skillRoot, 'reference'), { recursive: true });
  writeFileSync(path.join(skillRoot, 'reference/companion-skills.md'), '| Skill | Phase |\n| --- | --- |\n| `grilling` | 1 |\n');
  const plan = installPlan({ home, agents: ['claude', 'codex'], skillRoot });
  assert.ok(plan.lines.some(line => line.startsWith('SKILL MISSING claude')));
  assert.ok(plan.lines.includes('SKILL OK codex'));
  assert.ok(plan.lines.includes('COMPANIONS OK (1) (codex)'));
  assert.ok(plan.lines.includes('COMPANION UNVERIFIED: no skill folder found for agent claude (claude)'));
  mkdirSync(path.join(home, '.claude/skills/other'), { recursive: true });
  assert.ok(installPlan({ home, agents: ['claude'], skillRoot }).lines.includes('COMPANION MISSING grilling (claude)'));
  assert.equal(plan.links.length, 1);
  assert.deepEqual(plan.commands, ['npx -y skills update', 'npx -y skills add mattpocock/skills -g -a claude-code -y']);
  cleanup();
});
