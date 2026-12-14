// AC owners (spec section 2, `Owner` column) and the tests each owner needs.
export const OWNERS = ['local', 'display', 'external'];

const owners = value => value.toLowerCase().split('+').map(part => part.trim().replace(/\s*\(.*\)$/, ''));

export const hasOwner = (value, expected) => owners(value).includes(expected);

export const isDeliverable = value => !/^removed\b/i.test(value.trim()) && OWNERS.some(owner => hasOwner(value, owner));

// why: `local (existing)` marks an AC whose code already exists and only gains unit tests, never a new E2E.
const existing = value => /\blocal\s*\(existing\)/i.test(value);

export function acTestRequirements(value, { e2e = false, realApi = false } = {}) {
  const local = hasOwner(value, 'local');
  return {
    unit: local,
    e2e: e2e && local && !existing(value),
    real: realApi && (hasOwner(value, 'display') || hasOwner(value, 'external')),
  };
}
