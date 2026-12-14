// AC ↔ test traceability for one ticket. Reads the AC table (spec section 2) and the test table (plan section 2, or
// spec section 6 in lite mode) and checks that every AC has the tests its owner needs, that every named test file
// exists, that every TC id appears in an E2E file changed for the ticket, that the docs stay within their size caps,
// and, from review on, that every AC has PASS evidence or an accepted blocker. Run from the project root:
//   node <skill>/scripts/check-ac-trace.mjs --key PROJ-260 [--since <ref>] [--no-real]
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { evidenceCoverage } from './ac-coverage.mjs';
import { acTestRequirements, isDeliverable } from './ac-types.mjs';
import { parseArgs } from './lib/args.mjs';
import { capabilityOn, evidenceDir, isE2eFile, loadConfig, posix } from './lib/config.mjs';
import { changedFiles, filesInCommits, git } from './lib/git.mjs';
import { fail, isMain } from './lib/main.mjs';
import { backticked, column, firstTable, isFilled, section } from './lib/markdown.mjs';
import { readState } from './lib/state-io.mjs';
import { readDoc, specAcs, testRows } from './lib/ticket-docs.mjs';
import { expandAcIds, expandIds } from './tc-ids.mjs';

const REVIEW_ON = new Set(['review', 'g2', 'ship', 'done']);

export function sizeProblems(docs, limits) {
  return Object.entries(docs).filter(([, doc]) => doc.text !== null)
    .map(([kind, doc]) => [kind, doc, Buffer.byteLength(doc.text)])
    .filter(([kind, , size]) => limits[kind] && size > limits[kind])
    .map(([kind, doc, size]) => `${doc.file} is ${size} B, over the ${kind} cap of ${limits[kind]} B`);
}

// Test files named in a cell: backticked paths, `path: case` → path.
export const namedTestFiles = cell => backticked(cell).map(text => text.split(':')[0].trim()).filter(text => /\.[a-z0-9]+$/i.test(text));

export function traceProblems({ acOwners, rows, requirementsOf, fileExists, tcFound, noReal }) {
  const problems = [];
  const byAc = new Map();
  for (const row of rows) for (const id of expandAcIds(row.ac)) byAc.set(id, row);
  for (const [id, owner] of acOwners) {
    if (!isDeliverable(owner)) continue;
    const row = byAc.get(id);
    if (!row) {
      problems.push(`${id}: no row in the test table`);
      continue;
    }
    const needs = requirementsOf(owner);
    if (needs.unit && !isFilled(row.unit)) problems.push(`${id}: needs a unit / component test`);
    if (needs.e2e && !isFilled(row.e2e)) problems.push(`${id}: needs an E2E test`);
    if (needs.real && !noReal && !isFilled(row.real)) problems.push(`${id}: needs a real-API test`);
    for (const file of namedTestFiles(row.unit)) if (!fileExists(file)) problems.push(`${id}: test file ${file} does not exist`);
    const columns = noReal ? [row.e2e, row.visual] : [row.e2e, row.visual, row.real];
    for (const tc of expandIds(columns.join(' '))) if (!tcFound(tc)) problems.push(`${id}: ${tc} not found in the ticket's E2E files`);
  }
  for (const id of byAc.keys()) if (!acOwners.has(id)) problems.push(`${id}: test row for an AC the spec does not have`);
  return problems;
}

// PASS rows of evidence/<KEY>/INDEX.md, by AC and kind.
export function indexPasses(indexText) {
  const rows = firstTable(indexText);
  const pass = rows.filter(row => /^PASS/i.test(column(row, /^Result/i)));
  return {
    all: pass.flatMap(row => expandAcIds(column(row, /^AC/i))),
    real: pass.filter(row => /real/i.test(column(row, /^Kind/i))).flatMap(row => expandAcIds(column(row, /^AC/i))),
  };
}

export function checkAcTrace({ config, key, since, noReal = false, cwd = process.cwd() }) {
  const spec = readDoc(config, key, 'spec', cwd);
  if (!spec.text) return { fatal: `Missing ${spec.file}` };
  const plan = readDoc(config, key, 'plan', cwd);
  const report = readDoc(config, key, 'report', cwd);
  const { state } = readState(config, key, cwd);
  const problems = sizeProblems({ spec, plan, report }, config.docLimits);
  const acOwners = specAcs(spec.text);
  if (!acOwners.size) return { fatal: `No AC rows read from ${spec.file} section "## 2."` };

  const tracked = new Set(git(['ls-files'], { cwd, allowFail: true }).out.split(/\r?\n/).filter(Boolean));
  const fileExists = file => existsSync(path.join(cwd, file)) || [...tracked].some(known => known.endsWith(`/${file}`));
  const ticketFiles = new Set([
    ...changedFiles({ since: since ?? state?.sinceRef ?? undefined, cwd }),
    ...filesInCommits((state?.commits ?? []).map(commit => commit.sha), cwd),
  ].map(posix));
  const e2eText = [...ticketFiles].filter(file => isE2eFile(config, file) && existsSync(path.join(cwd, file)))
    .map(file => readFileSync(path.join(cwd, file), 'utf8')).join('\n');
  const tcFound = tc => new RegExp(`${tc}(?![0-9])`).test(e2eText);
  const requirementsOf = owner => acTestRequirements(owner, { e2e: capabilityOn(config, 'e2e'), realApi: capabilityOn(config, 'real-api') });
  problems.push(...traceProblems({ acOwners, rows: testRows({ specText: spec.text, planText: plan.text }), requirementsOf, fileExists, tcFound, noReal }));

  const indexPath = path.join(cwd, evidenceDir(config, key), 'INDEX.md');
  if (REVIEW_ON.has(state?.phase) && existsSync(indexPath)) {
    const passes = indexPasses(readFileSync(indexPath, 'utf8'));
    const coverage = evidenceCoverage({
      deliverableAcs: [...acOwners].filter(([, owner]) => isDeliverable(owner)).map(([id]) => id),
      passAcs: passes.all,
      realPassAcs: passes.real,
      acceptedBlockedAcs: (state.blocked ?? []).filter(item => item.decision === 'continue').map(item => item.ac),
    });
    problems.push(...coverage.missing.map(id => `${id}: no PASS evidence and no accepted blocker`));
    problems.push(...coverage.staleBlockers.map(id => `${id}: real-API PASS exists, resolve its blocker`));
    problems.push(...coverage.orphanEvidence.map(id => `${id}: evidence for an AC the spec does not deliver`));
  }
  const sizes = Object.entries({ spec, plan, report }).filter(([, doc]) => doc.text !== null).map(([kind, doc]) => `${kind} ${Buffer.byteLength(doc.text)} B`);
  return { problems, sizes };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['no-real'] });
  if (!args.key) fail('Usage: check-ac-trace.mjs --key <KEY> [--since <ref>] [--no-real]');
  const result = checkAcTrace({ config: loadConfig().config, key: args.key, since: args.since, noReal: args['no-real'] === true });
  if (result.fatal) fail(result.fatal);
  for (const problem of result.problems) console.log(`FAIL trace: ${problem}`);
  console.log(`${result.problems.length ? 'AC TRACE RED' : 'AC TRACE OK'} (${result.sizes.join(' · ')})`);
  process.exit(result.problems.length ? 1 : 0);
}
