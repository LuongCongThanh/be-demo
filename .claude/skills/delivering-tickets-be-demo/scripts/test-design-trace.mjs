// The test-design manifest and the plan's test table must agree, AC by AC and column by column.
import { isDeliverable } from './ac-types.mjs';
import { isFilled } from './lib/markdown.mjs';
import { expandAcIds } from './tc-ids.mjs';

const COLUMN_LAYERS = {
  unit: new Set(['unit', 'service-contract', 'component', 'hook']),
  e2e: new Set(['mocked-e2e', 'a11y', 'keyboard']),
  visual: new Set(['visual']),
  real: new Set(['real-api']),
};

export function analyseTestDesignTrace({ acOwners, designAcs, testRows }) {
  const problems = [];
  const deliverable = new Set([...acOwners].filter(([, owner]) => isDeliverable(owner)).map(([id]) => id));
  const designs = new Map(designAcs.map(ac => [ac.id, ac]));
  const rows = new Map();
  for (const row of testRows) {
    for (const id of expandAcIds(row.ac)) {
      if (rows.has(id)) problems.push(`${id}: duplicate rows in the test table`);
      rows.set(id, row);
    }
  }
  for (const id of deliverable) if (!designs.has(id)) problems.push(`${id}: missing from test-design.json`);
  for (const id of designs.keys()) if (!deliverable.has(id)) problems.push(`${id}: test-design entry is not a deliverable spec AC`);
  for (const id of deliverable) if (!rows.has(id)) problems.push(`${id}: missing from the test table`);

  for (const id of deliverable) {
    const design = designs.get(id);
    const row = rows.get(id);
    if (!design || !row) continue;
    const layers = new Set(design.layers ?? []);
    for (const [name, accepted] of Object.entries(COLUMN_LAYERS)) {
      const manifestHasLayer = [...accepted].some(layer => layers.has(layer));
      const planHasTest = isFilled(row[name]);
      if (manifestHasLayer && !planHasTest) problems.push(`${id}: manifest layer for ${name} has no test in the plan`);
      if (planHasTest && !manifestHasLayer) problems.push(`${id}: plan ${name} test has no matching manifest layer`);
    }
  }
  return problems;
}
