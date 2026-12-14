// Reads the parts of a ticket's spec and plan that the checks need.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ticketDoc } from './config.mjs';
import { column, firstTable, section } from './markdown.mjs';

export function readDoc(config, key, kind, cwd = process.cwd()) {
  const file = ticketDoc(config, key, kind);
  const full = path.join(cwd, file);
  return { file, text: existsSync(full) ? readFileSync(full, 'utf8') : null };
}

// Spec section 2: AC id → owner (`local`, `display`, `external`, `not a bug (PO)`, a removed row…).
export function specAcs(specText) {
  return new Map(firstTable(section(specText, 2))
    .map(row => [column(row, /^AC$/), column(row, /^Owner/i)])
    .filter(([id]) => /^AC\d+$/.test(id)));
}

// The test table: plan section 2, or spec section 6 in lite mode.
export function testRows({ specText, planText }) {
  const source = planText ? section(planText, 2) : section(specText ?? '', 6);
  return firstTable(source).map(row => ({
    ac: column(row, /^AC$/),
    unit: column(row, /^Unit/i),
    e2e: column(row, /^E2E/i),
    visual: column(row, /^Visual/i),
    real: column(row, /^Real/i),
  })).filter(row => row.ac);
}

// The text that names planned files: plan sections 0–1, or spec section 6 in lite mode.
export function plannedText({ specText, planText }) {
  return planText ? `${section(planText, 0)}\n${section(planText, 1)}` : section(specText ?? '', 6);
}
