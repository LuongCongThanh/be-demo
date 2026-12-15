// Writes a decision into spec section 5, keeping escaped pipes intact. Run from the project root:
//   node <skill>/scripts/spec-decision.mjs --key PROJ-260 --q Q3 --decision "<text>" --source "user G1, 2026-10-12"
//   node <skill>/scripts/spec-decision.mjs --key PROJ-260 --add "| Q9 | AC2 | … | … | … | … | … | no |"
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { loadConfig } from './lib/config.mjs';
import { fail, isMain } from './lib/main.mjs';
import { splitRow } from './lib/markdown.mjs';
import { readDoc } from './lib/ticket-docs.mjs';

const escapeCell = value => value.replace(/\r?\n/g, ' ').replace(/(?<!\\)\|/g, '\\|').trim();

function sectionBounds(lines) {
  const start = lines.findIndex(line => /^## 5\.(\s|$)/.test(line));
  if (start === -1) throw new Error('spec has no "## 5." section');
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index++) if (/^## \d+\./.test(lines[index])) {
    end = index;
    break;
  }
  return { start, end };
}

export function setDecision(spec, { q, decision, source }) {
  const lines = spec.split('\n');
  const { start, end } = sectionBounds(lines);
  const headerIndex = lines.findIndex((line, index) => index > start && index < end && line.trim().startsWith('|'));
  if (headerIndex === -1) throw new Error('section 5 has no table');
  const header = splitRow(lines[headerIndex].trim());
  const decisionColumn = header.findIndex(name => /^Decision/i.test(name));
  const sourceColumn = header.findIndex(name => /^Source/i.test(name));
  if (decisionColumn === -1 || sourceColumn === -1) throw new Error('section 5 table needs Decision and Source columns');
  const rowIndex = lines.findIndex((line, index) => index > headerIndex && index < end && splitRow(line.trim())[0] === q);
  if (rowIndex === -1) throw new Error(`no row ${q} in section 5`);
  const cells = splitRow(lines[rowIndex].trim());
  while (cells.length < header.length) cells.push('');
  cells[decisionColumn] = escapeCell(decision);
  cells[sourceColumn] = escapeCell(source);
  lines[rowIndex] = `| ${cells.join(' | ')} |`;
  return lines.join('\n');
}

export function addRow(spec, row) {
  if (!/^\|.*\|$/.test(row.trim())) throw new Error('--add needs a full table row: "| Q9 | … |"');
  const lines = spec.split('\n');
  const { start, end } = sectionBounds(lines);
  let last = -1;
  for (let index = start + 1; index < end; index++) if (lines[index].trim().startsWith('|')) last = index;
  if (last === -1) throw new Error('section 5 has no table');
  const id = splitRow(row.trim())[0];
  if (lines.slice(start, end).some(line => line.trim().startsWith('|') && splitRow(line.trim())[0] === id)) throw new Error(`row ${id} already exists`);
  lines.splice(last + 1, 0, row.trim());
  return lines.join('\n');
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const setting = args.q && args.decision !== undefined && args.source;
  if (!args.key || (!setting && !args.add)) fail('Usage: spec-decision.mjs --key <KEY> (--q <Qn> --decision <text> --source <text> | --add "<row>")');
  const { config } = loadConfig();
  const spec = readDoc(config, args.key, 'spec');
  if (!spec.text) fail(`Missing ${spec.file}`);
  let updated;
  try {
    updated = setting ? setDecision(spec.text, args) : addRow(spec.text, args.add);
  } catch (error) {
    console.log(`DECISION RED: ${error.message}`);
    process.exit(1);
  }
  writeFileSync(path.resolve(spec.file), updated);
  const size = [...updated].length;
  const limit = config.docLimits.spec;
  console.log(`DECISION OK ${setting ? args.q : 'row added'} · spec ${size} chars / ${limit} chars${size > limit ? ' (OVER LIMIT)' : ''}`);
}
