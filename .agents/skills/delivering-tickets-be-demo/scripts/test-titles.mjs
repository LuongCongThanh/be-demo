// Titles of the tests a ticket added, grouped by file: the Spec reviewer reads these instead of whole test files.
//   node <skill>/scripts/test-titles.mjs --base <ref>
import { parseArgs } from './lib/args.mjs';
import { isE2eFile, isTestFile, loadConfig } from './lib/config.mjs';
import { git } from './lib/git.mjs';
import { fail, isMain } from './lib/main.mjs';

const TITLE = /^\+\s*(?:(?:it|test|describe)(?:\.each\([^)]*\))?\s*\(|def test_\w+|func Test\w+|async def test_\w+)/;

export function addedTitles(diff, isTest) {
  const groups = new Map();
  let file = null;
  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      const name = line.slice(4).replace(/^b\//, '');
      file = name === '/dev/null' || !isTest(name) ? null : name;
      continue;
    }
    if (!file || !TITLE.test(line)) continue;
    if (!groups.has(file)) groups.set(file, []);
    groups.get(file).push(line.slice(1).trim());
  }
  return groups;
}

export const formatTitles = groups => [...groups].map(([file, titles]) => `## ${file}\n${titles.join('\n')}`).join('\n\n');

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.base) fail('Usage: test-titles.mjs --base <ref>');
  const { config } = loadConfig();
  const diff = git(['diff', args.base, '-U0', '--no-color']).out;
  console.log(formatTitles(addedTitles(diff, file => isTestFile(config, file) || isE2eFile(config, file))));
}
