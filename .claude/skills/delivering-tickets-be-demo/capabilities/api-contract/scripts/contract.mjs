// The part of an OpenAPI / Swagger document a ticket depends on, and the difference between two versions of it.
import { createHash } from 'node:crypto';

// why: examples are edited for other reasons; a changed example is not a contract change.
const withoutExamples = node => {
  if (Array.isArray(node)) return node.map(withoutExamples);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([name]) => name !== 'example' && name !== 'examples').map(([name, value]) => [name, withoutExamples(value)]));
};

const sortKeys = node => {
  if (Array.isArray(node)) return node.map(sortKeys);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(Object.keys(node).sort().map(name => [name, sortKeys(node[name])]));
};

// OpenAPI 3 refs (#/components/schemas/X) and Swagger 2 refs (#/definitions/X).
const refName = ref => /^#\/(?:components\/schemas|definitions)\/(.+)$/.exec(ref)?.[1];

// The paths matching `pattern` plus every schema they reference, transitively, without examples.
export function scopedContract(doc, pattern) {
  const match = new RegExp(pattern);
  const paths = Object.fromEntries(Object.entries(doc.paths ?? {}).filter(([route]) => match.test(route)));
  const all = doc.components?.schemas ?? doc.definitions ?? {};
  const schemas = {};
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    const name = typeof node.$ref === 'string' ? refName(node.$ref) : null;
    if (name && !(name in schemas)) {
      schemas[name] = all[name] ?? null;
      visit(schemas[name]);
    }
    Object.values(node).forEach(visit);
  };
  visit(paths);
  const contract = sortKeys(withoutExamples({ paths, schemas }));
  const sha = createHash('sha256').update(JSON.stringify(contract)).digest('hex').slice(0, 12);
  return { contract, sha, pathCount: Object.keys(paths).length, schemaCount: Object.keys(schemas).length };
}

const flatten = (node, prefix = '', out = {}) => {
  if (node && typeof node === 'object') {
    const entries = Object.entries(node);
    if (entries.length === 0) out[prefix] = Array.isArray(node) ? [] : {};
    for (const [key, value] of entries) flatten(value, prefix ? `${prefix}.${key}` : key, out);
  } else out[prefix] = node;
  return out;
};

// Leaf by leaf: `<dotted path>: <old> -> <new>`; empty when the contracts are the same.
export function contractDiff(before, after) {
  const a = flatten(before);
  const b = flatten(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter(key => JSON.stringify(a[key]) !== JSON.stringify(b[key]))
    .sort()
    .map(key => `${key}: ${JSON.stringify(a[key])} -> ${JSON.stringify(b[key])}`);
}
