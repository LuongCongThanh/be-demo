// Which evidence folders a collect run deletes. Each test keeps one folder per kind, overwritten by its latest run,
// so pruning only removes what the spec no longer asks for; everything else stays.
import { column, firstTable, section } from './lib/markdown.mjs';

// AC numbers named by a cell or folder: "AC1", "AC04-AC09" and "AC9–AC11" are ranges, so AC1 and AC01 are the same AC.
export function acNumbers(text) {
  const numbers = [];
  for (const [, from, to] of String(text).matchAll(/AC(\d+)(?:\s*[-–]\s*AC(\d+))?/g)) {
    for (let n = Number(from); n <= Number(to ?? from); n++) numbers.push(n);
  }
  return numbers;
}

// AC numbers still live in spec section 2: a removed AC has no row, or a row whose text or owner starts with REMOVED.
export function liveSpecAcs(specText) {
  return firstTable(section(specText ?? '', 2))
    .filter(row => !/^removed\b/i.test(column(row, /^Short/i)) && !/^removed\b/i.test(column(row, /^Owner/i)))
    .flatMap(row => acNumbers(column(row, /^AC$/)));
}

// A folder named after several ACs goes only when all of them are gone. An unreadable spec (no live AC) deletes nothing.
//   runs: [{ folder, ac }] read from every meta.json under evidence/<KEY>/
export function foldersToPrune({ runs, liveAcs }) {
  if (liveAcs.length === 0) return [];
  const live = new Set(liveAcs);
  return runs.filter(run => !acNumbers(run.ac).some(n => live.has(n))).map(run => ({ folder: run.folder, reason: 'removed (AC not in spec)' }));
}

// A run whose test left evidence-map.json, or now maps to another AC, stays on disk but proves nothing for any AC.
export const isMappedRun = (run, map) => map[run.test] === run.ac;
