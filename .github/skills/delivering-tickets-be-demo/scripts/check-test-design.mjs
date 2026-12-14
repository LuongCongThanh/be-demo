// Validates AC traits against required test layers and techniques, and against the plan's test table.
//   node <skill>/scripts/check-test-design.mjs --key PROJ-260
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from './lib/args.mjs';
import { capabilityOn, loadConfig, stateDir } from './lib/config.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readDoc, specAcs, testRows } from './lib/ticket-docs.mjs';
import { analyseTestDesign } from './test-rule-engine.mjs';
import { analyseTestDesignTrace } from './test-design-trace.mjs';

export const enabledLayerCapabilities = config => new Set(['e2e', 'a11y', 'visual', 'real-api'].filter(name => capabilityOn(config, name)));

export function checkTestDesign({ config, key, cwd = process.cwd() }) {
  const designPath = `${stateDir(config, key)}/test-design.json`;
  if (!existsSync(`${cwd}/${designPath}`)) return { fatal: `Missing ${designPath}: write it in phase 2 (reference/test-design.md).` };
  const document = JSON.parse(readFileSync(`${cwd}/${designPath}`, 'utf8'));
  const acs = Array.isArray(document) ? document : document.acs;
  if (!Array.isArray(acs)) return { fatal: `${designPath} must be an array or { "acs": [...] }` };
  const spec = readDoc(config, key, 'spec', cwd);
  if (!spec.text) return { fatal: `Missing ${spec.file}` };
  const plan = readDoc(config, key, 'plan', cwd);
  const acOwners = specAcs(spec.text);
  if (!acOwners.size) return { fatal: `No AC rows read from ${spec.file} section "## 2."` };
  const problems = [
    ...analyseTestDesign(acs, { enabled: enabledLayerCapabilities(config) }),
    ...analyseTestDesignTrace({ acOwners, designAcs: acs, testRows: testRows({ specText: spec.text, planText: plan.text }) }),
  ];
  return { problems, count: acs.length };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key) fail('Usage: check-test-design.mjs --key <KEY>');
  const result = checkTestDesign({ config: loadConfig().config, key: args.key });
  if (result.fatal) fail(result.fatal);
  for (const problem of result.problems) console.log(`FAIL test design: ${problem}`);
  console.log(result.problems.length ? 'TEST DESIGN RED' : `TEST DESIGN OK (${result.count} AC)`);
  process.exit(result.problems.length ? 1 : 0);
}
