// Checks .delivery/<key>/real-api-schedule.json and prints the order to run the real-API tests in.
//   node <skill>/capabilities/real-api/scripts/check-schedule.mjs --key PROJ-260
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig, stateDir } from '../../../scripts/lib/config.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';
import { analyseSchedule } from './real-api-schedule.mjs';

export function checkSchedule({ config, key, cwd = process.cwd() }) {
  const file = path.join(cwd, stateDir(config, key), 'real-api-schedule.json');
  if (!existsSync(file)) return { code: 2, lines: [`Missing ${stateDir(config, key)}/real-api-schedule.json (plan step: test data)`] };
  const document = JSON.parse(readFileSync(file, 'utf8'));
  const tests = Array.isArray(document) ? document : document.tests;
  if (!Array.isArray(tests)) return { code: 2, lines: ['real-api-schedule.json must be an array or { "tests": [...] }'] };
  const { order, problems } = analyseSchedule(tests);
  return {
    code: problems.length ? 1 : 0,
    lines: [...problems.map(problem => `FAIL schedule: ${problem}`), problems.length ? 'SCHEDULE RED' : `SCHEDULE OK: ${order.join(' -> ') || '(no real-API tests)'}`],
  };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key) fail('Usage: check-schedule.mjs --key <KEY>');
  const { code, lines } = checkSchedule({ config: loadConfig().config, key: args.key });
  for (const line of lines) (code === 2 ? console.error : console.log)(line);
  process.exit(code);
}
