import { describe, expect, it } from 'vitest';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { assertCanDisable, assertCanEnable, classifySearch } from '#src/modules/user-profile/models/customer-account-rules.js';

describe('classifySearch', () => {
  it.each([
    ['0912345678', '0912345678'],
    ['+84 912-345 678', '+84912345678'],
    ['  091 234  ', '091234'],
    ['+', '+'],
  ])('TC-CUST-102 (AC02): %j is a phone search for %j', (q, value) => {
    expect(classifySearch(q)).toEqual({ kind: 'phone', value });
  });

  it.each(['an@x.local', 'Nguyen', 'a1', 'abc-123', '0912a'])('TC-CUST-102 (AC02): %j is an email search', (q) => {
    expect(classifySearch(q)).toEqual({ kind: 'email', value: q });
  });

  it.each([undefined, '', '   ', '-', ' - '])('TC-CUST-102 (AC02): %j does not filter', (q) => {
    expect(classifySearch(q)).toBeNull();
  });
});

describe('customer account state transitions', () => {
  it.each([
    ['PENDING', true],
    ['ACTIVE', true],
    ['DISABLED', false],
  ] as const)('TC-CUST-108 (AC06): disabling from %s is allowed: %s', (status, allowed) => {
    const act = () => assertCanDisable(status);
    if (allowed) expect(act).not.toThrow();
    else expect(act).toThrow(ConflictError);
  });

  it.each([
    ['DISABLED', true],
    ['ACTIVE', false],
    ['PENDING', false],
  ] as const)('TC-CUST-108 (AC06): enabling from %s is allowed: %s', (status, allowed) => {
    const act = () => assertCanEnable(status);
    if (allowed) expect(act).not.toThrow();
    else expect(act).toThrow(ConflictError);
  });
});
