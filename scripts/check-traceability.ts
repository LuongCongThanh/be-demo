import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Checks the rule of docs/canonical/testing/traceability.md → "Ghi PASS": every test file a PASS cell
// names must exist and hold an `it`/`test` whose title starts with a code of the row.
export const TRACEABILITY_TABLE = 'docs/canonical/testing/traceability.md';

// Evidence is `<test path>[, <test path>...] @ <short sha>`; a path in a `Not assessed (...)` note has no `@`.
const EVIDENCE = /((?:[\w./-]+[.-]spec\.ts)(?:\s*,\s*[\w./-]+[.-]spec\.ts)*)\s*@\s*[0-9a-f]{7,40}\b/g;

// A call to `it`/`test` with its modifiers (`.concurrent`, `.each`), up to its opening `(` or tagged-template backtick.
const TEST_CALL = /\b(?:it|test)((?:\.\w+)*)\s*([(`])/g;
// A test that does not run proves nothing.
const NOT_RUN = /\.(?:skip|todo)\b/;
const STRING_ARGUMENT = /^\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/;

interface Row {
  line: number;
  codes: string[];
  test: string;
}

/** The rows of every table whose header has the columns `Mã` and `Test`; `null` when there is none. */
function rows(text: string): Row[] | null {
  const found: Row[] = [];
  let tables = 0;
  let header: string[] | null = null;
  text.split('\n').forEach((source, index) => {
    if (!source.startsWith('|')) {
      header = null;
      return;
    }
    const cells = source
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((cell) => cell.trim());
    if (cells[0] === 'Mã') {
      header = cells;
      if (cells.includes('Test')) tables += 1;
      return;
    }
    const testColumn = header?.indexOf('Test') ?? -1;
    if (testColumn < 0 || /^[-: ]+$/.test(cells[0] ?? '')) return;
    found.push({ line: index + 1, codes: cells[0]!.split(',').map((code) => code.trim()), test: cells[testColumn] ?? '' });
  });
  return tables > 0 ? found : null;
}

function evidenceFiles(cell: string): string[] {
  const files = [...cell.matchAll(EVIDENCE)].flatMap((match) => match[1]!.split(',').map((path) => path.trim()));
  return [...new Set(files)];
}

function blankComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** The index just after the `)` or backtick that closes the argument list opened before `start`, or -1. */
function closingIndex(code: string, start: number, open: string): number {
  if (open === '`') {
    const end = code.indexOf('`', start);
    return end < 0 ? -1 : end + 1;
  }
  let depth = 1;
  for (let index = start; index < code.length; index += 1) {
    if (code[index] === '(') depth += 1;
    if (code[index] === ')') depth -= 1;
    if (depth === 0) return index + 1;
  }
  return -1;
}

/** The title of every `it`/`test` that runs: its first string argument, after the table of an `.each`. */
function testTitles(text: string): string[] {
  const code = blankComments(text);
  const titles: string[] = [];
  for (const call of code.matchAll(TEST_CALL)) {
    const [whole, modifiers, open] = call as unknown as [string, string, string];
    if (NOT_RUN.test(modifiers)) continue;
    let argumentsStart = call.index + whole.length;
    if (modifiers.includes('.each')) {
      const end = closingIndex(code, argumentsStart, open);
      const next = end < 0 ? null : /^\s*\(/.exec(code.slice(end));
      if (!next) continue;
      argumentsStart = end + next[0].length;
    } else if (open !== '(') {
      continue;
    }
    const title = STRING_ARGUMENT.exec(code.slice(argumentsStart))?.[2];
    if (title !== undefined) titles.push(title);
  }
  return titles;
}

// A full code (`BR-CAT-20.3`, `US-502`), and a short one that takes the family of the code before it (`25.1`).
const FULL_CODE = /^[A-Z][A-Z\d]*(?:-[A-Z\d]+)*(?:\.\d+)*(?=[\s,:]|$)/;
const SHORT_CODE = /^\d+(?:\.\d+)*(?=[\s,:]|$)/;
// A section of business/05 (`Mục 4.5`), the code of the lifecycle rows that have no rule id.
const SECTION_CODE = /^Mục \d+(?:\.\d+)*(?=[\s,:]|$)/;

/**
 * The codes a title starts with. Before a colon each comma-separated item counts when it starts with a code:
 * `'BR-CAT-20.3, 25.1: …'` → `BR-CAT-20.3`, `BR-CAT-25.1`; `'US-1001 AC1, BR-AUTH-10: …'` → `US-1001`, `BR-AUTH-10`.
 * Without a colon only the first code counts.
 */
export function leadingCodes(title: string): string[] {
  const colon = title.indexOf(':');
  const items = colon >= 0 ? title.slice(0, colon).split(',') : [title];
  const codes: string[] = [];
  for (const item of items.map((text) => text.trim())) {
    const previous = codes.at(-1);
    const family = previous?.slice(0, previous.lastIndexOf('-') + 1);
    const full = FULL_CODE.exec(item)?.[0] ?? SECTION_CODE.exec(item)?.[0];
    const short = family ? SHORT_CODE.exec(item)?.[0] : undefined;
    if (full) codes.push(full);
    else if (short) codes.push(family + short);
    else break;
  }
  return codes;
}

/** A title code counts for a row code when it is that code or one of its sub-codes (`BR-CAT-26.4` for `BR-CAT-26`). */
function titledWithCode(title: string, rowCodes: string[]): boolean {
  return leadingCodes(title).some((code) => rowCodes.some((rowCode) => code === rowCode || code.startsWith(`${rowCode}.`)));
}

export function checkTraceability(root = resolve('.'), tablePath = TRACEABILITY_TABLE): string[] {
  const table = rows(readFileSync(join(root, tablePath), 'utf8'));
  if (!table) return [`${tablePath}: no table with the columns Mã and Test`];
  const errors: string[] = [];
  for (const row of table) {
    if (!row.test.includes('PASS')) continue;
    const where = `${tablePath}:${row.line} ${row.codes.join(', ')}`;
    const files = evidenceFiles(row.test);
    if (files.length === 0) errors.push(`${where}: PASS without evidence "<test path> @ <sha>"`);
    for (const file of files) {
      if (!existsSync(join(root, file))) {
        errors.push(`${where}: test file does not exist: ${file}`);
        continue;
      }
      const titles = testTitles(readFileSync(join(root, file), 'utf8'));
      if (!titles.some((title) => titledWithCode(title, row.codes))) {
        errors.push(`${where}: no it/test titled with a code of the row: ${file}`);
      }
    }
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const errors = checkTraceability();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log('Traceability PASS cells checked.');
}
