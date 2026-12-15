// Builds evidence/<KEY>/ for one ticket and rebuilds its INDEX.md, the text index the agent reads instead of images.
//   node <skill>/scripts/collect-evidence.mjs --key PROJ-260 [--results e2e-results.json ...] [--kind e2e|real]
// Test → AC map: .delivery/<key>/evidence-map.json, e.g. { "TC-CART-001": "AC01", "src/cart.test.js": "AC02-AC03" }.
// A key that is a file path is a unit / component test: it passes when the verify gate is green and the file exists.
// Any other key is an E2E test id: titles start with "<id>:", "[<id>]", "<id> (..." or "<id> ...", or equal the key.
// --results files are Playwright JSON or Vitest JSON (auto-detected). Unmapped tests are listed, not copied.
// Screenshots / video / trace are copied only with config evidence.media: true; the run's text result is always kept in meta.json.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { evidenceDir, loadConfig, logsDir, posix } from './lib/config.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readDoc } from './lib/ticket-docs.mjs';
import { foldersToPrune, isMappedRun, liveSpecAcs } from './evidence-prune.mjs';

const GATE_LOGS = ['verify', 'test-real'];
const TEST_ID = /^\[?([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)(?=[\]:\s(])/;
const MEDIA = [
  { match: name => name === 'video', what: 'video', ext: 'webm' },
  { match: name => name === 'trace', what: 'trace', ext: 'zip' },
  { match: name => name === 'screenshot', what: 'final', ext: 'png' },
  { match: name => name.startsWith('step-'), what: 'step', ext: 'png' },
];

export const slug = (text, max = 60) => text
  .normalize('NFD').replaceAll(/[̀-ͯ]/g, '').replaceAll(/[đĐ]/g, 'd').toLowerCase()
  .replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/^-|-$/g, '').slice(0, max).replace(/-$/, '');

export const isFileKey = key => /[\\/]/.test(key) || /\.[a-z0-9]+$/i.test(key);

// why: the reporter emits ANSI colour codes into error messages; INDEX.md must stay plain text.
const firstLine = message => String(message ?? '').replaceAll(/\u001b\[[0-9;]*m/g, '').split('\n')[0].trim().slice(0, 160);

// Playwright JSON reporter: suites → specs → tests → results; the last result is the retry that counts.
export function playwrightTests(report) {
  const tests = [];
  const walk = suite => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const result = test.results?.at(-1);
        if (!result) continue;
        tests.push({
          title: spec.title,
          status: result.status === 'passed' ? 'PASS' : 'FAIL',
          error: firstLine(result.errors?.[0]?.message ?? result.error?.message),
          seconds: Number(((result.duration ?? 0) / 1000).toFixed(1)),
          attachments: result.attachments ?? [],
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return tests;
}

// Vitest JSON reporter (`vitest run --reporter=json --outputFile=<file>`): testResults[].assertionResults[]; skipped tests are left out.
export function vitestTests(report) {
  return (report.testResults ?? []).flatMap(file => file.assertionResults ?? [])
    .filter(test => test.status === 'passed' || test.status === 'failed')
    .map(test => ({
      title: test.title,
      status: test.status === 'passed' ? 'PASS' : 'FAIL',
      error: firstLine(test.failureMessages?.[0]),
      seconds: Number(((test.duration ?? 0) / 1000).toFixed(1)),
      attachments: [],
    }));
}

// Auto-detect: a Vitest report has testResults, a Playwright report has suites.
export const parseTests = report => (Array.isArray(report?.testResults) ? vitestTests(report) : playwrightTests(report));

export function testIdOf(title, map) {
  if (map[title]) return title;
  const id = TEST_ID.exec(title)?.[1];
  return id && map[id] ? id : null;
}

export function mediaFiles(attachments, prefix) {
  let step = 0;
  const files = [];
  for (const attachment of attachments) {
    const kind = MEDIA.find(item => attachment.path && item.match(attachment.name ?? ''));
    if (!kind) continue;
    const what = kind.what === 'step' ? `${String(++step).padStart(2, '0')}-${slug(attachment.name.slice(5), 40)}` : kind.what;
    files.push({ from: attachment.path, name: `${prefix}_${what}.${kind.ext}` });
  }
  return files;
}

export function unitRows({ map, verifyGreen, exists }) {
  return Object.entries(map).filter(([test]) => isFileKey(test)).map(([test, ac]) => {
    let error = '';
    if (!exists(test)) error = 'test file not found';
    else if (!verifyGreen) error = 'verify gate not green';
    return { ac, test, kind: 'unit', result: error ? 'FAIL' : 'PASS', error, files: [], folder: 'logs/' };
  });
}

const cell = text => String(text ?? '').replaceAll('|', String.raw`\|`);

export function renderIndex(key, rows) {
  const sorted = [...rows].sort((a, b) => `${a.ac} ${a.kind} ${a.test}`.localeCompare(`${b.ac} ${b.kind} ${b.test}`));
  return [
    `# ${key}: evidence index`,
    '',
    'Generated by collect-evidence.mjs. One row per test; file names say what each file shows.',
    '',
    '| AC | Test | Kind | Result | First error | Files | Folder |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...sorted.map(row => `| ${row.ac} | ${cell(row.test)} | ${row.kind} | ${row.result} | ${cell(row.error) || '—'} | ${row.files.length ? row.files.map(cell).join(', ') : '—'} | \`${row.folder}\` |`),
    '',
  ].join('\n');
}

function* metaFiles(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* metaFiles(full);
    else if (entry.name === 'meta.json') yield full;
  }
}

function* allFiles(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* allFiles(full);
    else yield full;
  }
}

function copyGateLogs({ config, key, cwd, root }) {
  const copied = {};
  for (const label of GATE_LOGS) {
    const summary = path.join(cwd, logsDir(config, key), 'gate', label, 'summary.md');
    if (!existsSync(summary)) continue;
    mkdirSync(path.join(root, 'logs'), { recursive: true });
    copyFileSync(summary, path.join(root, 'logs', `${label}-summary.md`));
    copied[label] = readFileSync(summary, 'utf8');
  }
  return copied;
}

function collectRun({ test, id, ac, kind, key, root, media, at }) {
  const folder = path.join(root, kind, ac, slug(id, 80));
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const caseText = test.title.replace(TEST_ID, '').trim() || test.title;
  const files = media ? mediaFiles(test.attachments, `${key}_${ac}_${slug(id, 30)}-${slug(caseText, 40)}`).filter(file => existsSync(file.from)) : [];
  for (const file of files) copyFileSync(file.from, path.join(folder, file.name));
  const meta = { ac, test: id, title: test.title, kind, result: test.status, error: test.error, seconds: test.seconds, files: files.map(file => file.name), collectedAt: at };
  writeFileSync(path.join(folder, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  return folder;
}

export function collectEvidence({ config, key, results = [], kind = 'e2e', cwd = process.cwd(), at = new Date().toISOString() }) {
  const lines = [];
  const mapFile = path.join(cwd, config.paths.state, key.toLowerCase(), 'evidence-map.json');
  if (!existsSync(mapFile)) return { ok: false, lines: [`MISSING ${posix(path.relative(cwd, mapFile))}: write the test → AC map (phase 2)`] };
  const map = JSON.parse(readFileSync(mapFile, 'utf8'));
  const root = path.join(cwd, evidenceDir(config, key));
  mkdirSync(root, { recursive: true });
  const relative = file => posix(path.relative(root, file));

  const logs = copyGateLogs({ config, key, cwd, root });
  if (!logs.verify) lines.push('WARN no verify gate summary: run slice-gate.mjs --label verify first');
  const verifyGreen = /GATE GREEN/.test(logs.verify ?? '');

  const unmapped = [];
  for (const resultsFile of results) {
    for (const test of parseTests(JSON.parse(readFileSync(path.resolve(cwd, resultsFile), 'utf8')))) {
      const id = testIdOf(test.title, map);
      if (!id) {
        unmapped.push(test.title.slice(0, 80));
        continue;
      }
      const folder = collectRun({ test, id, ac: map[id], kind, key, root, media: config.evidence.media === true, at });
      lines.push(`${test.status} ${relative(folder)}`);
    }
  }

  const runs = [...metaFiles(root)].map(file => ({ ...JSON.parse(readFileSync(file, 'utf8')), folder: path.dirname(file) }));
  const pruned = foldersToPrune({ runs, liveAcs: liveSpecAcs(readDoc(config, key, 'spec', cwd).text) });
  for (const { folder, reason } of pruned) {
    rmSync(folder, { recursive: true, force: true });
    if (readdirSync(path.dirname(folder)).length === 0) rmdirSync(path.dirname(folder));
    lines.push(`${reason} ${relative(folder)}`);
  }
  const gone = new Set(pruned.map(item => item.folder));
  const kept = runs.filter(run => !gone.has(run.folder));
  const rows = [
    ...kept.filter(run => isMappedRun(run, map)).map(run => ({ ...run, folder: `${relative(run.folder)}/` })),
    ...unitRows({ map, verifyGreen, exists: file => existsSync(path.join(cwd, file)) }),
  ];
  writeFileSync(path.join(root, 'INDEX.md'), renderIndex(key, rows));
  lines.push(`INDEX: ${posix(path.relative(cwd, path.join(root, 'INDEX.md')))} (${rows.length} rows, ${rows.filter(row => row.result !== 'PASS').length} FAIL)`);

  const stale = kept.filter(run => !isMappedRun(run, map));
  if (stale.length) lines.push(`kept, not indexed (test left evidence-map.json or moved AC): ${stale.map(run => relative(run.folder)).join(' | ')}`);
  if (unmapped.length) lines.push(`unmapped (not collected): ${unmapped.join(' | ')}`);
  const limit = (config.evidence.maxFileMB ?? 5) * 1024 * 1024;
  for (const file of allFiles(root)) {
    const size = statSync(file).size;
    if (size > limit) lines.push(`LARGE ${posix(path.relative(cwd, file))} ${(size / 1024 / 1024).toFixed(1)} MB: ask the user before committing it`);
  }
  return { ok: true, lines, rows };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { repeated: ['results'] });
  if (!args.key) fail('Usage: collect-evidence.mjs --key <KEY> [--results <playwright or vitest json> ...] [--kind e2e|real]');
  if (args.kind && !['e2e', 'real'].includes(args.kind)) fail('--kind must be e2e or real');
  const { config } = loadConfig();
  const { ok, lines } = collectEvidence({ config, key: args.key, results: args.results ?? [], kind: args.kind ?? 'e2e' });
  for (const line of lines) console.log(line);
  process.exit(ok ? 0 : 1);
}
