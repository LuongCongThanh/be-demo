// Ticket 119 verify: runs every TC-LAYOUT check for real and writes a Playwright-shaped JSON report
// (the shape collect-evidence.mjs reads). Run from the repo root:
//   node .delivery/119-migrate-all-modules-to-plain-layout/verify-checks.mjs
// E2E (TC-LAYOUT-009) needs .env.test loaded and FRONTEND_URL/CMS_URL set (see .delivery/gotchas/e2e-empty-url-env.md).
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = '.delivery/119-migrate-all-modules-to-plain-layout/logs/verify-results.json';
const MODULES = 'src/modules';
const OLD = ['application', 'domain', 'infrastructure', 'presentation'];
const sh = (cmd, env = {}) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      out.push(p + '/');
      walk(p, out);
    } else out.push(p);
  }
  return out;
};
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};

const checks = [
  ['TC-LAYOUT-001: no application/, domain/, infrastructure/ or presentation/ folder under src/modules', () => {
    const bad = walk(MODULES).filter((p) => p.endsWith('/') && OLD.includes(p.split('/').at(-2)));
    assert(bad.length === 0, `old folders: ${bad.join(', ')}`);
  }],
  ['TC-LAYOUT-002: every moved file exists at its new path and nothing is left at an old path', () => {
    const renames = sh(`git diff --cached -M --name-status HEAD -- ${MODULES}`).split('\n').filter((l) => l.startsWith('R'));
    const missing = renames.map((l) => l.split('\t')[2]).filter((p) => !existsSync(p));
    // 160 moves; the Q7 rename (payment-gateway.client.ts -> .port.ts) folds into its move
    assert(renames.length === 160, `expected 160 renames, got ${renames.length}`);
    assert(renames.some((l) => l.endsWith('services/contracts/payment-gateway.port.ts')), 'Q7 rename missing');
    assert(missing.length === 0, `missing: ${missing.join(', ')}`);
  }],
  ['TC-LAYOUT-003: decorators in decorators/, mappers in mappers/, test fakes in testing/', () => {
    const files = walk(MODULES).filter((p) => !p.endsWith('/'));
    const bad = files.filter(
      (p) =>
        (p.endsWith('.decorator.ts') && !p.includes('/decorators/')) ||
        (p.endsWith('.mapper.ts') && !p.includes('/mappers/')) ||
        (/(test-fakes|test-providers|test-services)\.ts$/.test(p) && !/\/testing\/[^/]+$/.test(p)),
    );
    assert(bad.length === 0, `misplaced: ${bad.join(', ')}`);
  }],
  ['TC-LAYOUT-004: payment and category data/ split by technology, category models/ flattened', () => {
    for (const d of ['payment/data/prisma', 'payment/data/gateways/momo', 'payment/data/gateways/vnpay', 'catalog/category/data/prisma', 'catalog/category/data/translation'])
      assert(existsSync(join(MODULES, d)), `missing ${d}`);
    for (const d of ['models', 'errors', 'localization']) assert(!existsSync(join(MODULES, 'catalog/category/models', d)), `nested models/${d}`);
  }],
  ['TC-LAYOUT-005: the generator reports old-named folders (probe suite)', () => {
    sh('npx vitest run scripts/oxlint-boundaries -t "old layer folder names are rejected"');
  }],
  ['TC-LAYOUT-006: the seven boundary rules hold on the new names (probe suite)', () => {
    const out = sh('npx vitest run scripts/oxlint-boundaries');
    assert(/Tests\s+62 passed/.test(out), 'expected 62 probes');
  }],
  ['TC-LAYOUT-007: typecheck, build, lint, lint:boundaries:check and npm test pass', () => {
    for (const c of ['npm run typecheck', 'npm run build', 'npm run lint', 'npm run lint:boundaries:check']) sh(c);
  }],
  ['TC-LAYOUT-008: npm test runs 796 tests (789 on HEAD + 7 new probes)', () => {
    const out = sh('npm test');
    assert(/Tests\s+796 passed \(796\)/.test(out), 'expected 796 passed');
  }],
  ['TC-LAYOUT-009: e2e suite passes on be_demo_test', () => {
    assert(/_test$/.test(new URL(process.env.DATABASE_URL ?? 'x://h/none').pathname), 'load .env.test first');
    const out = sh('npm run test:e2e', { FRONTEND_URL: 'http://localhost:3000', CMS_URL: 'http://localhost:3001' });
    assert(/Tests\s+375 passed \| 6 skipped/.test(out), 'unexpected e2e totals');
  }],
  ['TC-LAYOUT-010: openapi.json is unchanged after openapi:write', () => {
    sh('npm run openapi:write');
    sh('git diff --exit-code --quiet docs/openapi/openapi.json');
  }],
  ['TC-LAYOUT-011: old module paths remain only in historical docs; agents:check passes', () => {
    const hits = sh(`git grep -lE "modules/[a-z-]+(/[a-z-]+)?/(application|domain|infrastructure|presentation)/" -- docs .claude .github AGENTS.md || true`)
      .split('\n')
      .filter(Boolean)
      .filter((p) => !/^docs\/supporting\/(archive|reports)\/|^docs\/supporting\/plan\/tasks\/(done|wontfix)\//.test(p));
    // git grep searches tracked files in the working tree; the new ticket file is untracked until the commit
    assert(hits.filter((p) => !p.includes('todo/119-')).length === 0, `old paths in: ${hits.join(', ')}`);
    sh('npm run agents:check');
  }],
];

const specs = [];
for (const [title, run] of checks) {
  const start = Date.now();
  let status = 'passed';
  let message;
  try {
    run();
  } catch (error) {
    status = 'failed';
    message = String(error.stderr || error.message).split('\n').find(Boolean);
  }
  specs.push({ title, tests: [{ results: [{ status, duration: Date.now() - start, ...(message ? { error: { message } } : {}) }] }] });
  console.log(`${status === 'passed' ? 'PASS' : 'FAIL'} ${title}${message ? ` — ${message}` : ''}`);
}
writeFileSync(OUT, `${JSON.stringify({ suites: [{ title: 'ticket 119 verify', specs }] }, null, 2)}\n`);
console.log(`wrote ${OUT}`);
