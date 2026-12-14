// Test-case ids (`TC-LOGIN-003`, ranges `TC-LOGIN-001..004`) and AC ids (`AC03`, ranges `AC1-AC4`) found in text.
const TC_PREFIX = String.raw`TC-(?:[A-Z][A-Z0-9]*-)*`;
const TC_RANGE = new RegExp(String.raw`(${TC_PREFIX})(\d+)\.\.(\d+)`, 'g');
const TC_ID = new RegExp(String.raw`${TC_PREFIX}\d+(?![\d.]|-\d)`, 'g');

export function expandIds(text) {
  const ids = new Set();
  for (const [, prefix, from, to] of text.matchAll(TC_RANGE)) {
    for (let n = Number(from); n <= Number(to); n++) ids.add(`${prefix}${String(n).padStart(from.length, '0')}`);
  }
  for (const [id] of text.replace(TC_RANGE, ' ').matchAll(TC_ID)) ids.add(id);
  return [...ids];
}

// why: evidence folders and merged table rows name AC ranges (AC1-AC4, AC9–AC11); every AC inside is covered.
export function expandAcIds(text) {
  const ids = new Set();
  for (const [, from, to] of text.matchAll(/AC(\d+)\s*[-–]\s*AC(\d+)/g)) {
    for (let n = Number(from); n <= Number(to); n++) ids.add(`AC${String(n).padStart(from.length, '0')}`);
  }
  for (const [id] of text.matchAll(/AC\d+/g)) ids.add(id);
  return [...ids];
}
