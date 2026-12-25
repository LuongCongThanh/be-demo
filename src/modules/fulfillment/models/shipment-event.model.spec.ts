import { describe, expect, it } from 'vitest';
import {
  meaningOfGhnStatus,
  needsOrderChange,
  nextAttemptAt,
  shipmentEventDedupKey,
  storedGhnPayload,
} from '#src/modules/fulfillment/models/shipment-event.model.js';

describe('meaningOfGhnStatus', () => {
  // Bảng độc lập với code: 23 mã của GHN (Order Status Codes) và quyết định spec 128 Q1.
  it.each([
    ['ready_to_pick', 'CREATED', 'progress'],
    ['picking', 'CREATED', 'progress'],
    ['money_collect_picking', 'CREATED', 'progress'],
    ['picked', 'PICKED', 'progress'],
    ['storing', 'PICKED', 'progress'],
    ['sorting', 'PICKED', 'progress'],
    ['transporting', 'PICKED', 'progress'],
    ['delivering', 'DELIVERING', 'progress'],
    ['money_collect_delivering', 'DELIVERING', 'progress'],
    ['delivery_fail', 'DELIVERING', 'progress'],
    ['waiting_to_return', 'DELIVERING', 'progress'],
    ['delivered', 'DELIVERED', 'delivered'],
    ['return', 'RETURNING', 'returned'],
    ['return_transporting', 'RETURNING', 'returned'],
    ['return_sorting', 'RETURNING', 'returned'],
    ['returning', 'RETURNING', 'returned'],
    ['return_fail', 'RETURNING', 'returned'],
    ['returned', 'RETURNED', 'returned'],
    ['exception', 'EXCEPTION', 'incident'],
    ['lost', 'EXCEPTION', 'incident'],
    ['damage', 'EXCEPTION', 'incident'],
    ['scrap', 'EXCEPTION', 'incident'],
    ['cancel', 'CANCELLED', 'cancelled'],
  ])('BR-SHP-06: GHN %s → shipment %s, outcome %s', (ghnStatus, shipmentStatus, outcome) => {
    expect(meaningOfGhnStatus(ghnStatus)).toEqual({ shipmentStatus, outcome });
  });

  it('BR-SHP-06: an unknown code (or an inherited property name) has no meaning', () => {
    expect(meaningOfGhnStatus('teleported')).toBeNull();
    expect(meaningOfGhnStatus('toString')).toBeNull();
  });
});

describe('needsOrderChange', () => {
  it('BR-SHP-08: progress and unknown codes never reach the order; delivered, return, incidents do', () => {
    expect(needsOrderChange(meaningOfGhnStatus('delivering'), 'PICKED')).toBe(false);
    expect(needsOrderChange(null, 'PICKED')).toBe(false);
    expect(needsOrderChange(meaningOfGhnStatus('delivered'), 'DELIVERING')).toBe(true);
    expect(needsOrderChange(meaningOfGhnStatus('return'), 'DELIVERING')).toBe(true);
    expect(needsOrderChange(meaningOfGhnStatus('lost'), 'DELIVERING')).toBe(true);
  });

  it('BR-SHP-08: GHN cancel after the system cancelled the shipment is a passed step, any other cancel is an incident', () => {
    expect(needsOrderChange(meaningOfGhnStatus('cancel'), 'CANCELLED')).toBe(false);
    expect(needsOrderChange(meaningOfGhnStatus('cancel'), 'CREATED')).toBe(true);
  });
});

describe('shipmentEventDedupKey', () => {
  it('Mục 4.2: status and GHN time form the key, so a repeated callback and the same change read by reconciliation collide', () => {
    const at = new Date('2026-12-24T03:15:00.000Z');
    expect(shipmentEventDedupKey('delivered', at)).toBe('delivered@2026-12-24T03:15:00.000Z');
    expect(shipmentEventDedupKey('delivered', at)).toBe(shipmentEventDedupKey('delivered', new Date(at.getTime())));
    expect(shipmentEventDedupKey('delivered', at)).not.toBe(shipmentEventDedupKey('returned', at));
  });
});

describe('storedGhnPayload', () => {
  it('BR-SHP-06: keeps only the status fields and drops the shipper name, phone and proof-of-delivery URL', () => {
    const payload = {
      OrderCode: 'GHN1',
      ClientOrderCode: 'ORD-1',
      Type: 'switch_status',
      Status: 'delivered',
      Time: '2026-12-24T03:15:00Z',
      Reason: '',
      ShipperName: 'Nguyễn Văn A',
      ShipperPhone: '0900000000',
      PodURL: 'https://example.test/pod.jpg',
    };
    expect(storedGhnPayload(payload)).toEqual({
      OrderCode: 'GHN1',
      ClientOrderCode: 'ORD-1',
      Type: 'switch_status',
      Status: 'delivered',
      Time: '2026-12-24T03:15:00Z',
      Reason: '',
    });
  });
});

describe('nextAttemptAt', () => {
  const received = new Date('2026-12-24T00:00:00.000Z');

  it('Mục 4.2: an early event is retried after 1, 2, 5, 10, 30 minutes, then hourly', () => {
    const after = (attempts: number) => nextAttemptAt(attempts, received, received)!.getTime() - received.getTime();
    expect([1, 2, 3, 4, 5, 6, 7].map(after)).toEqual([1, 2, 5, 10, 30, 60, 60].map((minutes) => minutes * 60_000));
  });

  it('Mục 4.2: the 9th failed attempt still schedules a retry, the 10th stops', () => {
    expect(nextAttemptAt(9, received, received)).not.toBeNull();
    expect(nextAttemptAt(10, received, received)).toBeNull();
  });

  it('Mục 4.2: no retry is scheduled past 24 hours after the event was received', () => {
    const late = new Date(received.getTime() + 23 * 60 * 60_000 + 30 * 60_000);
    expect(nextAttemptAt(6, received, late)).toBeNull();
    expect(nextAttemptAt(5, received, late)).toEqual(new Date(late.getTime() + 30 * 60_000));
  });
});
