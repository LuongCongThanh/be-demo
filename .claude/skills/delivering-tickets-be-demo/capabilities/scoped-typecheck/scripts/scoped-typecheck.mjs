// Runs the project's typecheck once and splits its errors into ticket-caused (in a file the ticket changed) and
// pre-existing (everywhere else). Red only on ticket-caused errors; pre-existing ones are counted for the report.
//   node <skill>/capabilities/scoped-typecheck/scripts/scoped-typecheck.mjs [<file> ...] [--since <ref>] [--command "<cmd>"]
// Command: --command, else capabilities.scoped-typecheck.command, else commands.typecheck.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig, posix } from '../../../scripts/lib/config.mjs';
import { changedFiles, ticketBase } from '../../../scripts/lib/git.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';

// tsc `file(l,c): error TS…`; mypy / pyright `file:l[:c]: [- ]error: …`; go build / vet `file:l:c: <message>`.
const FORMATS = [
  /^(.+?)\(\d+,\d+\): error\b/,
  /^(.+?):\d+(?::\d+)?:?\s*(?:-\s*)?error\b/i,
  /^(\S+\.go):\d+:\d+: (?!warning|note)/,
];

export function errorFile(line, cwd = process.cwd()) {
  for (const format of FORMATS) {
    const file = format.exec(line.trim())?.[1];
    if (file) return posix(path.isAbsolute(file) ? path.relative(cwd, file) : file).replace(/^\.\//, '');
  }
  return null;
}

export function splitErrors(output, changed, cwd = process.cwd()) {
  const set = new Set(changed.map(file => posix(file).replace(/^\.\//, '')));
  const ticket = [];
  const elsewhere = [];
  let unparsed = 0;
  for (const line of output.split(/\r?\n/)) {
    const file = errorFile(line, cwd);
    if (file) (set.has(file) ? ticket : elsewhere).push(line.trim());
    else if (/\berror\b/i.test(line) && !/^Found \d+ errors?\b/.test(line.trim())) unparsed++;
  }
  return { ticket, elsewhere, unparsed };
}

export function scopedTypecheck({ config, files, since, command, cwd = process.cwd() }) {
  const cmd = command ?? config.capabilities?.['scoped-typecheck']?.command ?? config.commands?.typecheck;
  if (!cmd) return { ok: false, lines: ['TYPECHECK RED: no command (commands.typecheck)'] };
  const changed = files?.length ? files : changedFiles({ since: since ?? ticketBase({ baseBranch: config.git.baseBranch, cwd }) ?? undefined, cwd });
  const run = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: config.gate?.timeoutMs });
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  const { ticket, elsewhere, unparsed } = splitErrors(output, changed, cwd);
  const lines = ticket.map(line => `FAIL typecheck: ${line}`);
  // why: a failing command whose errors name no file (config error, crash) must not pass as "no ticket errors".
  const crashed = run.status !== 0 && ticket.length === 0 && elsewhere.length === 0;
  if (crashed) lines.push(...output.trim().split(/\r?\n/).slice(-10).map(line => `FAIL typecheck: ${line}`));
  const summary = `${ticket.length} in changed files · ${elsewhere.length} pre-existing elsewhere${unparsed ? ` · ${unparsed} unparsed` : ''}`;
  lines.push(ticket.length || crashed ? `TYPECHECK RED (${summary})` : `TYPECHECK OK (${summary})`);
  return { ok: !ticket.length && !crashed, lines };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const { exists, config } = loadConfig();
  if (!exists) fail('No delivery.config.json in this folder');
  const { ok, lines } = scopedTypecheck({ config, files: args._, since: args.since, command: args.command });
  for (const line of lines) console.log(line);
  process.exit(ok ? 0 : 1);
}
