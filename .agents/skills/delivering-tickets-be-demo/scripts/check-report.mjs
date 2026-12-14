// Report completeness for one ticket. Run from the project root:
//   node <skill>/scripts/check-report.mjs --key PROJ-260
import { isDeliverable } from './ac-types.mjs';
import { parseArgs } from './lib/args.mjs';
import { loadConfig } from './lib/config.mjs';
import { fail, isMain } from './lib/main.mjs';
import { column, firstTable, hasSection, isFilled, section, splitRow } from './lib/markdown.mjs';
import { readState } from './lib/state-io.mjs';
import { readDoc, specAcs } from './lib/ticket-docs.mjs';
import { expandAcIds } from './tc-ids.mjs';
import { emptySections, placeholders } from './report-quality.mjs';

const PASS = /✅|\bPASS\b/i;
const BLOCKED = /⏸|\bblocked\b/i;
const FAILED = /❌|\bFAIL/i;

// why: the info string after the opening fence (```bash) is not a command, so only lines inside the fence count.
export function hasFencedCommand(md) {
  let inside = false;
  for (const line of md.split('\n')) {
    if (line.trimStart().startsWith('```')) inside = !inside;
    else if (inside && line.trim()) return true;
  }
  return false;
}

export function reportProblems({ report, acOwners, state, limit }) {
  const problems = [];
  for (let number = 1; number <= 7; number++) if (!hasSection(report, number)) problems.push(`section ${number} is missing`);
  const size = Buffer.byteLength(report);
  if (limit && size > limit) problems.push(`report is ${size} B, over the cap of ${limit} B`);
  for (const { line, text } of placeholders(report)) problems.push(`line ${line}: template placeholder ${text}`);
  for (const heading of emptySections(report)) problems.push(`section "${heading}" is empty`);

  // why: the header table has blank column titles, so rows are read as raw cells instead of keyed objects.
  const resultsLine = report.split(/^## 1\./m)[0].split('\n').find(line => /^\| *Results *\|/i.test(line));
  const resultsCell = resultsLine ? splitRow(resultsLine)[1] ?? '' : '';
  if (!/\d+ *\/ *\d+/.test(resultsCell) || /<[^>]+>/.test(resultsCell)) problems.push('header "Results" needs final test counts (n/n)');

  const rows = new Map();
  for (const row of firstTable(section(report, 2))) for (const id of expandAcIds(column(row, /^AC$/))) rows.set(id, row);
  const blocked = new Map((state?.blocked ?? []).map(item => [item.ac, item]));
  for (const [id, owner] of acOwners) {
    if (!isDeliverable(owner)) continue;
    const row = rows.get(id);
    if (!row) {
      problems.push(`${id}: no row in section 2`);
      continue;
    }
    const result = column(row, /^Result/i);
    if (!PASS.test(result) && !BLOCKED.test(result) && !FAILED.test(result)) problems.push(`${id}: result must be ✅ / ❌ / ⏸`);
    if (PASS.test(result) && !isFilled(column(row, /^Evidence/i))) problems.push(`${id}: a passing AC needs its evidence path`);
    if (BLOCKED.test(result) && !blocked.has(id)) problems.push(`${id}: marked blocked but state.blocked has no item for it`);
  }
  const requests = section(report, 3);
  for (const id of blocked.keys()) if (!requests.includes(id)) problems.push(`${id}: blocker needs its request in section 3`);
  if (!hasFencedCommand(section(report, 7))) problems.push('section 7 needs the re-run commands in a code block');
  return problems;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key) fail('Usage: check-report.mjs --key <KEY>');
  const { config } = loadConfig();
  const report = readDoc(config, args.key, 'report');
  if (!report.text) fail(`Missing ${report.file}`);
  const spec = readDoc(config, args.key, 'spec');
  if (!spec.text) fail(`Missing ${spec.file}`);
  const { state } = readState(config, args.key);
  const problems = reportProblems({ report: report.text, acOwners: specAcs(spec.text), state, limit: config.docLimits.report });
  for (const problem of problems) console.log(`FAIL report: ${problem}`);
  console.log(problems.length ? 'REPORT RED' : `REPORT OK (${Buffer.byteLength(report.text)} B)`);
  process.exit(problems.length ? 1 : 0);
}
