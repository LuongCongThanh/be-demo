// Validates delivery.config.json against config/delivery.config.schema.json without a dependency.
// Supports the subset that schema uses: type (one or a list), properties, required, additionalProperties
// (boolean or schema), items, enum, minimum, format "regex", and local "$ref": "#/$defs/<name>".
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SKILL_ROOT } from './main.mjs';

export const SCHEMA_FILE = path.join(SKILL_ROOT, 'config', 'delivery.config.schema.json');

const typeOf = value => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
};

const typeMatches = (actual, expected) => actual === expected || (expected === 'number' && actual === 'integer');

function resolveRef(schema, root) {
  if (!schema?.$ref) return schema;
  const name = /^#\/\$defs\/(.+)$/.exec(schema.$ref)?.[1];
  if (!name || !root.$defs?.[name]) throw new Error(`unsupported $ref ${schema.$ref}`);
  return root.$defs[name];
}

export function validate(value, schema, { root = schema, at = '' } = {}) {
  const rule = resolveRef(schema, root);
  const where = at || '(root)';
  const problems = [];
  if (rule.type) {
    const expected = [rule.type].flat();
    if (!expected.some(type => typeMatches(typeOf(value), type))) {
      return [`${where}: expected ${expected.join(' or ')}, got ${typeOf(value)}`];
    }
  }
  if (rule.enum && !rule.enum.includes(value)) problems.push(`${where}: must be one of ${rule.enum.join(', ')}`);
  if (rule.minimum !== undefined && typeof value === 'number' && value < rule.minimum) problems.push(`${where}: must be ≥ ${rule.minimum}`);
  if (rule.format === 'regex' && typeof value === 'string') {
    try {
      new RegExp(value);
    } catch (error) {
      problems.push(`${where}: invalid regex (${error.message})`);
    }
  }
  if (Array.isArray(value) && rule.items) {
    value.forEach((item, index) => problems.push(...validate(item, rule.items, { root, at: `${at}[${index}]` })));
  }
  if (typeOf(value) === 'object') {
    for (const name of rule.required ?? []) if (!(name in value)) problems.push(`${where}: missing ${name}`);
    for (const [name, child] of Object.entries(value)) {
      const childAt = at ? `${at}.${name}` : name;
      const known = rule.properties?.[name];
      if (known) problems.push(...validate(child, known, { root, at: childAt }));
      else if (rule.additionalProperties === false) problems.push(`${childAt}: unknown field`);
      else if (typeof rule.additionalProperties === 'object') problems.push(...validate(child, rule.additionalProperties, { root, at: childAt }));
    }
  }
  return problems;
}

export const loadSchema = (file = SCHEMA_FILE) => JSON.parse(readFileSync(file, 'utf8'));

// Problems in the raw config file (before defaults are merged), so a typo is reported where the user wrote it.
export const configProblems = (raw, schema = loadSchema()) => validate(raw, schema);
