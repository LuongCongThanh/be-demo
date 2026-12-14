// Dependency-direction rules from the config, checked on import specifiers read with plain regexes (no parser needed).
//   rule: { "name": "...", "from": "<regex on the file path>", "forbid": ["<regex on the import>"], "except": ["<regex on the file path>"] }
// Named groups captured by `from` are substituted into `forbid` as $<name>, escaped, so one rule can say
// "a feature imports no other feature": from "^src/features/(?<f>[^/]+)/", forbid "^@features/(?!$<f>/)".
import { importsOf } from '../../../scripts/lib/imports.mjs';

export { importsOf, isSourceFile } from '../../../scripts/lib/imports.mjs';

const escape = text => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

export function ruleProblems(rules) {
  const problems = [];
  for (const [index, rule] of rules.entries()) {
    const label = rule.name ?? `rules[${index}]`;
    if (typeof rule.from !== 'string' || !Array.isArray(rule.forbid) || rule.forbid.length === 0) problems.push(`${label}: needs "from" and a non-empty "forbid" list`);
    for (const source of [rule.from, ...(rule.forbid ?? []), ...(rule.except ?? [])].filter(item => typeof item === 'string')) {
      try {
        new RegExp(source.replaceAll(/\$<\w+>/g, 'x'));
      } catch (error) {
        problems.push(`${label}: bad regex ${source}: ${error.message}`);
      }
    }
  }
  return problems;
}

export function checkFile(file, source, rules) {
  const problems = [];
  const imports = importsOf(file, source);
  for (const [index, rule] of rules.entries()) {
    const match = new RegExp(rule.from).exec(file);
    if (!match || (rule.except ?? []).some(pattern => new RegExp(pattern).test(file))) continue;
    const groups = match.groups ?? {};
    const forbid = rule.forbid.map(pattern => new RegExp(pattern.replaceAll(/\$<(\w+)>/g, (_, name) => escape(groups[name] ?? ''))));
    for (const item of imports) {
      if (forbid.some(pattern => pattern.test(item.value))) problems.push(`${file}:${item.line}: ${rule.name ?? `rules[${index}]`}: must not import ${item.value}`);
    }
  }
  return problems;
}
