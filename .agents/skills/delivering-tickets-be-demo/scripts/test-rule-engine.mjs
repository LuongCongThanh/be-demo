// Which test layers and techniques each AC trait requires (reference/test-design.md).
export const TEST_RULES = new Map([
  ['business-rule', { layers: ['unit'] }],
  ['numeric-boundary', { layers: ['unit'], techniques: ['boundary-value'] }],
  ['validation', { layers: ['unit'], techniques: ['equivalence-partition'] }],
  ['multi-condition', { layers: ['unit'], techniques: ['decision-table'] }],
  ['workflow', { layers: ['mocked-e2e'], techniques: ['state-transition'] }],
  ['endpoint-change', { layers: ['service-contract'] }],
  ['ui-change', { layers: ['component'] }],
  ['user-flow', { layers: ['mocked-e2e'] }],
  ['backend-dependent', { layers: ['real-api'] }],
  ['layout-change', { layers: ['visual'] }],
  ['screen-or-modal', { layers: ['a11y'] }],
  ['form-or-modal', { layers: ['keyboard'] }],
]);

export const TEST_LAYERS = new Set(['unit', 'service-contract', 'component', 'hook', 'mocked-e2e', 'real-api', 'visual', 'a11y', 'keyboard']);

export const TEST_TECHNIQUES = new Set(['boundary-value', 'equivalence-partition', 'decision-table', 'state-transition']);

// why: a layer whose capability is off cannot be planned, so its rule must not demand it (ADR 0001).
export const LAYER_CAPABILITY = { 'mocked-e2e': 'e2e', keyboard: 'e2e', a11y: 'a11y', visual: 'visual', 'real-api': 'real-api' };

export const layerAvailable = (layer, enabled) => !LAYER_CAPABILITY[layer] || enabled.has(LAYER_CAPABILITY[layer]);

function stringSet(value, field, acId, problems) {
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string' || item.trim() === '')) {
    problems.push(`${acId}: ${field} must be an array of non-empty strings`);
    return new Set();
  }
  if (new Set(value).size !== value.length) problems.push(`${acId}: ${field} must not contain duplicates`);
  return new Set(value);
}

const nonEmptyStrings = value => Array.isArray(value) && value.length > 0 && value.every(item => typeof item === 'string' && item.trim() !== '');

function validateTechniqueChecks(ac, techniques, problems) {
  const checks = ac.techniqueChecks;
  if (techniques.size > 0 && (!checks || typeof checks !== 'object' || Array.isArray(checks))) {
    problems.push(`${ac.id}: techniqueChecks object is required for declared techniques`);
    return;
  }
  if (techniques.has('boundary-value')) {
    const items = checks['boundary-value'];
    if (!Array.isArray(items) || items.length === 0 || items.some(item => !item?.variable || !nonEmptyStrings(item.points))) {
      problems.push(`${ac.id}: boundary-value requires [{ variable, points: [...] }]`);
    }
  }
  if (techniques.has('equivalence-partition')) {
    const item = checks['equivalence-partition'];
    if (!nonEmptyStrings(item?.valid) || !nonEmptyStrings(item?.invalid)) problems.push(`${ac.id}: equivalence-partition requires non-empty valid and invalid arrays`);
  }
  if (techniques.has('decision-table')) {
    const item = checks['decision-table'];
    const conditions = item?.conditions;
    const complete = nonEmptyStrings(conditions) && conditions.length >= 2 && Array.isArray(item?.rules) && item.rules.length >= 2
      && item.rules.every(rule => rule?.when && typeof rule.when === 'object' && typeof rule.outcome === 'string' && rule.outcome.trim() !== ''
        && conditions.every(condition => Object.hasOwn(rule.when, condition)));
    if (!complete) problems.push(`${ac.id}: decision-table requires >=2 conditions and >=2 complete { when, outcome } rules`);
  }
  if (techniques.has('state-transition')) {
    const item = checks['state-transition'];
    const validShape = Array.isArray(item?.valid) && item.valid.length > 0 && item.valid.every(row => row?.from && row?.event && row?.to && row?.outcome);
    const invalidShape = Array.isArray(item?.invalid) && item.invalid.length > 0 && item.invalid.every(row => row?.from && row?.event && row?.outcome);
    if (!validShape || !invalidShape) problems.push(`${ac.id}: state-transition requires valid { from, event, to, outcome } and invalid { from, event, outcome } rows`);
  }
}

export function analyseTestDesign(acs, { enabled = new Set(['e2e', 'a11y', 'visual', 'real-api']) } = {}) {
  const problems = [];
  const ids = acs.map(ac => ac.id);
  if (new Set(ids).size !== ids.length) problems.push('AC ids must be unique');
  for (const [index, ac] of acs.entries()) {
    if (typeof ac.id !== 'string' || !/^AC\d+$/.test(ac.id)) problems.push(`acs[${index}].id must match AC<digits>`);
    const acId = typeof ac.id === 'string' ? ac.id : `acs[${index}]`;
    const traits = stringSet(ac.traits, 'traits', acId, problems);
    const layers = stringSet(ac.layers, 'layers', acId, problems);
    const techniques = stringSet(ac.techniques ?? [], 'techniques', acId, problems);
    if (traits.size === 0) problems.push(`${acId}: traits must not be empty`);
    for (const trait of traits) {
      const rule = TEST_RULES.get(trait);
      if (!rule) {
        problems.push(`${acId}: unknown trait ${trait}`);
        continue;
      }
      for (const layer of rule.layers ?? []) if (layerAvailable(layer, enabled) && !layers.has(layer)) problems.push(`${acId}: ${trait} requires layer ${layer}`);
      for (const technique of rule.techniques ?? []) if (!techniques.has(technique)) problems.push(`${acId}: ${trait} requires technique ${technique}`);
    }
    for (const layer of layers) {
      if (!TEST_LAYERS.has(layer)) problems.push(`${acId}: unknown layer ${layer}`);
      else if (!layerAvailable(layer, enabled)) problems.push(`${acId}: layer ${layer} needs capability ${LAYER_CAPABILITY[layer]}, which is off`);
    }
    for (const technique of techniques) if (!TEST_TECHNIQUES.has(technique)) problems.push(`${acId}: unknown technique ${technique}`);
    validateTechniqueChecks(ac, techniques, problems);
    if (layers.size === 0) problems.push(`${acId}: layers must not be empty`);
    if (!nonEmptyStrings(ac.cases)) problems.push(`${acId}: cases must name at least one observable outcome`);
  }
  return problems;
}
