import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkTraceability, TRACEABILITY_TABLE as TABLE } from './check-traceability.js';

const roots: string[] = [];

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'traceability-'));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A traceability table whose rows start at line 5. */
function table(...rows: Array<[codes: string, test: string]>): string {
  return [
    '# Traceability',
    '',
    '| Mã | Kịch bản | Test |',
    '| --- | --- | --- |',
    ...rows.map(([codes, test]) => `| ${codes} | kịch bản | ${test} |`),
    '',
  ].join('\n');
}

describe('check-traceability: PASS cells name tests titled with the row code', () => {
  it('TC-TRACE-001: a PASS cell whose test is titled with the row code has no error', () => {
    const root = fixture({
      [TABLE]: table(['BR-VCH-10', 'PASS: test/a.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'], ['BR-VCH-11', 'Not assessed']),
      'test/a.e2e-spec.ts': "it('BR-VCH-10: làm tròn xuống', () => {});\n",
    });
    expect(checkTraceability(root)).toEqual([]);
  });

  it('TC-TRACE-002: a missing test file names the line, the codes and the file', () => {
    const root = fixture({
      [TABLE]: table(['BR-VCH-10', 'PASS: test/missing.e2e-spec.ts @ 1a2b3c4, npm run test:e2e']),
    });
    expect(checkTraceability(root)).toEqual([`${TABLE}:5 BR-VCH-10: test file does not exist: test/missing.e2e-spec.ts`]);
  });

  it('TC-TRACE-003: a file without a test titled with the row code names the line, the codes and the file', () => {
    const root = fixture({
      [TABLE]: table(['BR-VCH-10', 'PASS: test/a.e2e-spec.ts, src/a.spec.ts @ 1a2b3c4, npm test']),
      'test/a.e2e-spec.ts': "describe('BR-VCH-10: vouchers', () => {\n  it('rounds down', () => {});\n});\n",
      'src/a.spec.ts': "it('BR-VCH-10: rounds down', () => {});\n",
    });
    expect(checkTraceability(root)).toEqual([`${TABLE}:5 BR-VCH-10: no it/test titled with a code of the row: test/a.e2e-spec.ts`]);
  });

  it('TC-TRACE-004: a row with several codes passes when a test is titled with any of them', () => {
    const root = fixture({
      [TABLE]: table(['BR-CAT-01, BR-CAT-02, BR-CAT-20', 'PASS: test/a.e2e-spec.ts @ 1a2b3c4, npm run test:e2e']),
      'test/a.e2e-spec.ts': "it.each([1, 2])('BR-CAT-02: case %s', () => {});\n",
    });
    expect(checkTraceability(root)).toEqual([]);
  });

  it('TC-TRACE-006: a sub-code counts for its row; a longer number does not', () => {
    const root = fixture({
      [TABLE]: table(
        ['BR-CAT-26', 'PASS: test/sub.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'],
        ['BR-CAT-2', 'PASS: test/longer.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'],
      ),
      'test/sub.e2e-spec.ts': "it('BR-CAT-26.4: suit price is the sum', () => {});\n",
      'test/longer.e2e-spec.ts': "it('BR-CAT-20: needs an enabled offering', () => {});\n",
    });
    expect(checkTraceability(root)).toEqual([`${TABLE}:6 BR-CAT-2: no it/test titled with a code of the row: test/longer.e2e-spec.ts`]);
  });

  it('TC-TRACE-005: a cell with PASS and Not assessed checks only the PASS evidence', () => {
    const root = fixture({
      [TABLE]: table([
        'BR-CAT-26',
        'PASS phần liên kết: test/a.e2e-spec.ts @ 1a2b3c4, npm run test:e2e. Giá tổng: Not assessed (test/untitled.e2e-spec.ts chưa mang mã dòng)',
      ]),
      'test/a.e2e-spec.ts': "it('BR-CAT-26.2: links the components', () => {});\n",
      'test/untitled.e2e-spec.ts': "it('sums the price', () => {});\n",
    });
    expect(checkTraceability(root)).toEqual([]);
  });

  it('TC-TRACE-007: every code listed before the colon counts, a short code taking the family of the one before', () => {
    const root = fixture({
      [TABLE]: table(
        ['BR-CAT-25', 'PASS: test/a.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'],
        ['BR-AUTH-10', 'PASS: test/b.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'],
        ['BR-AUTH-12', 'PASS: test/c.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'],
      ),
      'test/a.e2e-spec.ts': "it('BR-CAT-20.3, 25.1: a bespoke-only suit publishes', () => {});\n",
      'test/b.e2e-spec.ts': "it('US-1001 AC1, US-1201, BR-AUTH-10: invite then set password', () => {});\n",
      'test/c.e2e-spec.ts': "it('BR-AUTH-01 then BR-AUTH-12: not a list', () => {});\n",
    });
    expect(checkTraceability(root)).toEqual([`${TABLE}:7 BR-AUTH-12: no it/test titled with a code of the row: test/c.e2e-spec.ts`]);
  });

  it('TC-TRACE-008: a PASS cell without a "<path> @ <sha>" group is an error', () => {
    const root = fixture({
      [TABLE]: table(['US-502', 'PASS: test/a.e2e-spec.ts, npm run test:e2e']),
      'test/a.e2e-spec.ts': "it('US-502: signs in with Google', () => {});\n",
    });
    expect(checkTraceability(root)).toEqual([`${TABLE}:5 US-502: PASS without evidence "<test path> @ <sha>"`]);
  });
});

describe('check-traceability: what counts as a test title', () => {
  const row: [string, string] = ['BR-VCH-10', 'PASS: test/a.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'];
  const missing = `${TABLE}:5 BR-VCH-10: no it/test titled with a code of the row: test/a.e2e-spec.ts`;

  it('TC-TRACE-010: a skipped or todo test, or one in a comment, does not count', () => {
    // Built from parts so the staging guard against focused or skipped tests does not read this fixture as one.
    const notRun = (modifier: string) => `it.${modifier}('BR-VCH-10: rounds down', () => {});`;
    const tests = [notRun('skip'), notRun('todo'), "// it('BR-VCH-10: rounds down', () => {});", "/* test('BR-VCH-10: rounds down', () => {}); */"];
    for (const test of tests) {
      const root = fixture({ [TABLE]: table(row), 'test/a.e2e-spec.ts': `${test}\n` });
      expect(checkTraceability(root), test).toEqual([missing]);
    }
  });

  it('TC-TRACE-011: each with parentheses in its data, a tagged-template each and .concurrent count', () => {
    const tests = [
      "it.each([[new Date(0), 'a(b)']])('BR-VCH-10: rounds %s', () => {});",
      "it.each`\n  a    | b\n  ${1} | ${2}\n`('BR-VCH-10: rounds $a', () => {});",
      "it.concurrent('BR-VCH-10: rounds down', async () => {});",
    ];
    for (const test of tests) {
      const root = fixture({ [TABLE]: table(row), 'test/a.e2e-spec.ts': `${test}\n` });
      expect(checkTraceability(root), test).toEqual([]);
    }
  });

  it('TC-TRACE-013: a section code of the order lifecycle ("Mục 4.5") counts like a rule code', () => {
    const passed: [string, string] = ['Mục 4.5', 'PASS: test/a.e2e-spec.ts @ 1a2b3c4, npm run test:e2e'];
    const titled = fixture({ [TABLE]: table(passed), 'test/a.e2e-spec.ts': "it('Mục 4.5, T9: refuses the cancel', () => {});\n" });
    const other = fixture({ [TABLE]: table(passed), 'test/a.e2e-spec.ts': "it('Mục 4.51: another section', () => {});\n" });
    expect(checkTraceability(titled)).toEqual([]);
    expect(checkTraceability(other)).toEqual([`${TABLE}:5 Mục 4.5: no it/test titled with a code of the row: test/a.e2e-spec.ts`]);
  });

  it('TC-TRACE-012: a table file without a Mã and Test header is an error, not a silent pass', () => {
    const root = fixture({ [TABLE]: '# Traceability\n\n| Code | Test |\n| --- | --- |\n| BR-VCH-10 | PASS: x.spec.ts @ 1a2b3c4 |\n' });
    expect(checkTraceability(root)).toEqual([`${TABLE}: no table with the columns Mã and Test`]);
  });
});

describe('check-traceability CLI', () => {
  it('TC-TRACE-009: exits 1 and prints the errors, 0 when the table is clean', () => {
    const run = (root: string) => spawnSync(process.execPath, [join(import.meta.dirname, 'check-traceability.ts')], { cwd: root, encoding: 'utf8' });
    const clean = fixture({ [TABLE]: table(['BR-VCH-10', 'Not assessed']) });
    const broken = fixture({ [TABLE]: table(['BR-VCH-10', 'PASS: test/missing.e2e-spec.ts @ 1a2b3c4, npm run test:e2e']) });
    expect(run(clean)).toMatchObject({ status: 0, stdout: expect.stringContaining('checked') });
    expect(run(broken)).toMatchObject({
      status: 1,
      stderr: `${TABLE}:5 BR-VCH-10: test file does not exist: test/missing.e2e-spec.ts\n`,
    });
  });
});
