// Import specifiers of a source file, read with plain regexes (no parser): JS / TS / Vue / Svelte and Python.
export const JS_SOURCE = /\.[cm]?[jt]sx?$|\.vue$|\.svelte$/;
export const PY_SOURCE = /\.py$/;
const JS_IMPORTS = [
  /\bimport\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"]+)['"]/g,
  /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})(?:\s+as\s+\w+)?\s+from\s+['"]([^'"]+)['"]/g,
  /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
];
const PY_IMPORTS = [/^\s*from\s+([\w.]+)\s+import\b/gm, /^\s*import\s+([\w.]+)/gm];

export const isSourceFile = file => JS_SOURCE.test(file) || PY_SOURCE.test(file);

const lineOf = (source, index) => source.slice(0, index).split('\n').length;

// why: commented-out imports are not dependencies; blanking keeps every other index, so line numbers stay right.
const withoutComments = (source, python) => python
  ? source.replace(/#.*$/gm, match => ' '.repeat(match.length))
  : source.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"])\/\/.*$/gm, match => match.replace(/[^\n]/g, ' '));

export function importsOf(file, source) {
  const python = PY_SOURCE.test(file);
  if (!python && !JS_SOURCE.test(file)) return [];
  const text = withoutComments(source, python);
  const found = new Map();
  for (const pattern of python ? PY_IMPORTS : JS_IMPORTS) {
    for (const match of text.matchAll(pattern)) {
      const index = match.index + match[0].indexOf(match[1]);
      if (!found.has(index)) found.set(index, { value: match[1], line: lineOf(source, index) });
    }
  }
  return [...found.entries()].sort(([a], [b]) => a - b).map(([, item]) => item);
}
