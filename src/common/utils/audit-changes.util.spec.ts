import { describe, expect, it } from 'vitest';
import { auditChanges, auditSnapshot } from '#src/common/utils/audit-changes.util.js';

describe('auditSnapshot', () => {
  it('keeps only the named fields and turns dates, bigints and missing values into JSON', () => {
    const record = { id: 'a', name: 'Áo', price: 250_000n, startsAt: new Date('2026-12-01T00:00:00Z'), note: undefined, secret: 'x' };

    expect(auditSnapshot(record, ['name', 'price', 'startsAt', 'note'])).toEqual({
      name: 'Áo',
      price: 250_000,
      startsAt: '2026-12-01T00:00:00.000Z',
      note: null,
    });
  });

  it('keeps a bigint beyond the safe integer range exact as a string', () => {
    expect(auditSnapshot({ amount: 2n ** 60n }, ['amount'])).toEqual({ amount: '1152921504606846976' });
  });
});

describe('auditChanges', () => {
  it('keeps only the fields whose value changed, on both sides', () => {
    const before = { name: 'Áo', isVisible: true, sortOrder: 1 };
    const after = { name: 'Áo sơ mi', isVisible: true, sortOrder: 2 };

    expect(auditChanges(before, after, ['name', 'isVisible', 'sortOrder'])).toEqual({
      before: { name: 'Áo', sortOrder: 1 },
      after: { name: 'Áo sơ mi', sortOrder: 2 },
    });
  });

  it('treats equal dates and equal nested values as unchanged', () => {
    const before = { endsAt: new Date('2026-12-31T00:00:00Z'), tags: ['a', 'b'] };
    const after = { endsAt: new Date('2026-12-31T00:00:00Z'), tags: ['a', 'b'] };

    expect(auditChanges(before, after, ['endsAt', 'tags'])).toEqual({ before: {}, after: {} });
  });

  it('records a value that became null', () => {
    expect(auditChanges({ nameEn: 'Shirt' }, { nameEn: null }, ['nameEn'])).toEqual({
      before: { nameEn: 'Shirt' },
      after: { nameEn: null },
    });
  });
});
