import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AdjustInventoryDto } from '#src/modules/inventory/admin/dto/inventory.dto.js';

async function errorsOf(body: Record<string, unknown>) {
  return (await validate(plainToInstance(AdjustInventoryDto, body))).map((error) => error.property);
}

describe('AdjustInventoryDto', () => {
  it.each(['RECEIPT', 'DAMAGED', 'SAMPLE', 'COUNT_CORRECTION'])('US-701 AC2: reason %s is accepted without a note', async (reason) => {
    expect(await errorsOf({ delta: 3, reason })).toEqual([]);
  });

  it('US-701 AC2: a reason outside the fixed list, or no reason, is rejected', async () => {
    expect(await errorsOf({ delta: 3, reason: 'Received stock' })).toEqual(['reason']);
    expect(await errorsOf({ delta: 3 })).toEqual(['reason']);
  });

  it('US-701 AC2: OTHER needs a note; a blank note counts as missing', async () => {
    expect(await errorsOf({ delta: -1, reason: 'OTHER' })).toEqual(['note']);
    expect(await errorsOf({ delta: -1, reason: 'OTHER', note: '   ' })).toEqual(['note']);
    expect(await errorsOf({ delta: -1, reason: 'OTHER', note: 'Gift for a partner' })).toEqual([]);
  });

  it('US-701 AC2: a note has at most 500 characters', async () => {
    expect(await errorsOf({ delta: 1, reason: 'DAMAGED', note: 'x'.repeat(500) })).toEqual([]);
    expect(await errorsOf({ delta: 1, reason: 'DAMAGED', note: 'x'.repeat(501) })).toEqual(['note']);
  });
});
