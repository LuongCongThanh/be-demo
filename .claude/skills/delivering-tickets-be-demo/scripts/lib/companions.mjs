// Finds which companion skills (reference/companion-skills.md) are installed for the agent that runs the flow.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { backticked, column, firstTable } from './markdown.mjs';

const SKIP_DIRS = new Set(['.git', 'node_modules']);
const MAX_DEPTH = 7;

// why: the table is the one list of companions, so a retro that adds a skill there needs no script change.
export function companionNames(skillRoot) {
  const file = path.join(skillRoot, 'reference', 'companion-skills.md');
  if (!existsSync(file)) return [];
  return firstTable(readFileSync(file, 'utf8')).flatMap(row => backticked(column(row, /^Skill$/i)));
}

// Folders each agent loads skills from (user level, plugins, project level), plus config companions.roots.<agent>.
export function skillRoots(agent, { home = os.homedir(), cwd = process.cwd(), extra = {} } = {}) {
  const user = {
    claude: ['.claude/skills', '.claude/plugins'],
    codex: ['.agents/skills', '.codex/skills', '.codex/plugins'],
    copilot: ['.copilot/skills', '.agents/skills', '.copilot/plugins', '.copilot/installed-plugins'],
  };
  const project = { claude: ['.claude/skills'], codex: ['.agents/skills'], copilot: ['.github/skills', '.agents/skills', '.claude/skills'] };
  const agents = user[agent] ? [agent] : Object.keys(user);
  const roots = agents.flatMap(name => [
    ...user[name].map(dir => path.join(home, dir)),
    ...project[name].map(dir => path.join(cwd, dir)),
    ...(extra[name] ?? []).map(dir => path.resolve(cwd, dir.replace(/^~(?=[\\/])/, home))),
  ]);
  return [...new Set(roots)];
}

const frontmatterName = text => /^---\r?\n[\s\S]*?^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m.exec(text)?.[1];

// Skill names found under the roots: the frontmatter `name` of every SKILL.md, or its folder name.
export function installedSkills(roots) {
  const names = new Set();
  const walk = (dir, depth) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.name === 'SKILL.md' && entry.isFile()) {
        names.add(frontmatterName(readFileSync(full, 'utf8')) ?? path.basename(dir));
      } else if (depth < MAX_DEPTH && !SKIP_DIRS.has(entry.name) && (entry.isDirectory() || entry.isSymbolicLink())) {
        walk(full, depth + 1);
      }
    }
  };
  const searched = roots.filter(root => existsSync(root));
  for (const root of searched) walk(root, 0);
  return { names, searched };
}

// why: a plugin may publish a skill as "<plugin>:<name>"; the flow only needs the bare name.
export function companionStatus({ required, installed }) {
  const bare = new Set([...installed].map(name => name.split(':').at(-1)));
  return { missing: required.filter(name => !bare.has(name)) };
}

export function checkCompanions({ agent, skillRoot, home, cwd, extra }) {
  const required = companionNames(skillRoot);
  const { names, searched } = installedSkills(skillRoots(agent, { home, cwd, extra }));
  if (required.length === 0) return { lines: [], missing: [] };
  if (searched.length === 0) return { lines: [`COMPANION UNVERIFIED: no skill folder found for agent ${agent}`], missing: [] };
  const { missing } = companionStatus({ required, installed: names });
  return {
    lines: missing.length ? missing.map(name => `COMPANION MISSING ${name}`) : [`COMPANIONS OK (${required.length})`],
    missing,
  };
}
