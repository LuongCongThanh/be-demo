import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { GhnWardMappingService } from '#src/modules/fulfillment/services/ghn-ward-mapping.service.js';
import { ShipmentCreationService } from '#src/modules/fulfillment/services/shipment-creation.service.js';
import type { ShipmentEventService } from '#src/modules/fulfillment/services/shipment-event.service.js';
import type { ShipmentPollingService } from '#src/modules/fulfillment/services/shipment-polling.service.js';
import { ShippingFeeService } from '#src/modules/fulfillment/services/shipping-fee.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { InMemoryAdministrativeUnitRepository } from '#src/modules/fulfillment/testing/in-memory-administrative-unit.repository.js';
import { InMemoryGhnWardMappingRepository } from '#src/modules/fulfillment/testing/in-memory-ghn-ward-mapping.repository.js';
import { InMemoryShipmentRepository } from '#src/modules/fulfillment/testing/in-memory-shipment.repository.js';
import { RecordingOutbox } from '#src/modules/fulfillment/testing/recording-outbox.js';
import { ShipmentStatus } from '#src/modules/fulfillment/models/shipment.model.js';

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

function createService() {
  const units = new InMemoryAdministrativeUnitRepository(
    [
      { code: '79', name: 'Thành phố Hồ Chí Minh', isActive: true },
      { code: '01', name: 'Thành phố Hà Nội', isActive: true },
      { code: '10', name: 'Tỉnh Đã Bỏ', isActive: false },
    ],
    [
      { code: '26740', provinceCode: '79', name: 'Phường Sài Gòn', isActive: true },
      { code: '26734', provinceCode: '79', name: 'Phường Đã Bỏ', isActive: false },
      { code: '00004', provinceCode: '01', name: 'Phường Ba Đình', isActive: true },
      { code: '10001', provinceCode: '10', name: 'Xã Còn Lại', isActive: true },
    ],
  );
  const shipments = new InMemoryShipmentRepository();
  const ghn = new FakeGhnClient();
  const outbox = new RecordingOutbox();
  const runner = new InlineTransactionRunner();
  const mappings = new InMemoryGhnWardMappingRepository();
  const wardMappings = new GhnWardMappingService(units, mappings, ghn);
  const creation = new ShipmentCreationService(shipments, units, mappings, ghn, outbox, runner);
  // Sự kiện GHN và Đối soát có spec riêng (`shipment-event`, `shipment-polling`); FulfillmentService chỉ chuyển tiếp.
  const events = {} as ShipmentEventService;
  const polling = {} as ShipmentPollingService;
  const fees = new ShippingFeeService(mappings, ghn);
  return { service: new FulfillmentService(units, shipments, creation, ghn, outbox, events, polling, wardMappings, fees), shipments, ghn, outbox };
}

const { service } = createService();

describe('FulfillmentService.assertDeliveryArea', () => {
  it('BR-ORD-04: accepts an active ward of its active province', async () => {
    await expect(service.assertDeliveryArea({ provinceCode: '79', wardCode: '26740' })).resolves.toBeUndefined();
  });

  it.each([
    ['an unknown province', '99', '26740', 'invalid_province'],
    ['an inactive province, even with its own ward', '10', '10001', 'invalid_province'],
    ['a malformed province', '79\0', '26740', 'invalid_province'],
    ['an unknown ward', '79', '99999', 'invalid_ward'],
    ['an inactive ward', '79', '26734', 'invalid_ward'],
    ['a ward of another province', '79', '00004', 'invalid_ward'],
    ['a malformed ward', '79', '26740 ', 'invalid_ward'],
  ])('BR-ORD-04: rejects %s', async (_case, provinceCode, wardCode, code) => {
    const error = await service.assertDeliveryArea({ provinceCode, wardCode }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toMatchObject({ code });
  });
});

describe('FulfillmentService hand-over', () => {
  let ctx: ReturnType<typeof createService>;
  const handover = { orderId: 'order-1', codAmount: 700_000n, actorUserId: 'staff-1' };

  beforeEach(() => {
    ctx = createService();
  });

  it('BR-SHP-05: a hand-over starts a creating shipment and publishes one event holding only the order id', async () => {
    await ctx.service.requestHandover(handover);

    await expect(ctx.shipments.findByOrderId('order-1')).resolves.toMatchObject({ status: 'CREATING', codAmount: 700_000n });
    expect(ctx.outbox.events).toEqual([
      { type: 'fulfillment.handover-requested', aggregateType: 'order', aggregateId: 'order-1', payload: { orderId: 'order-1' } },
    ]);
    await expect(ctx.service.hasPendingCreation('order-1')).resolves.toBe(true);
  });

  it('BR-SHP-05: a second hand-over after a failure reuses the same shipment row', async () => {
    await ctx.service.requestHandover(handover);
    const first = await ctx.shipments.findByOrderId('order-1');
    await ctx.shipments.markPendingAs('order-1', 'CREATION_FAILED', 'Sai số điện thoại');
    await expect(ctx.service.hasPendingCreation('order-1')).resolves.toBe(false);

    await ctx.service.requestHandover(handover);

    await expect(ctx.shipments.findByOrderId('order-1')).resolves.toMatchObject({ id: first?.id, status: 'CREATING', lastError: null });
    expect(ctx.outbox.events).toHaveLength(2);
  });

  it('BR-SHP-05: recording a creation failure keeps the GHN message and only applies while the shipment waits', async () => {
    await ctx.service.requestHandover(handover);

    await expect(ctx.service.recordCreationFailure('order-1', 'PHONE_INVALID: sai số')).resolves.toBe(true);
    await expect(ctx.service.recordCreationFailure('order-1', 'again')).resolves.toBe(false);
    await expect(ctx.shipments.findByOrderId('order-1')).resolves.toMatchObject({
      status: 'CREATION_FAILED',
      lastError: 'PHONE_INVALID: sai số',
    });
  });

  it.each(['CREATING', 'CREATION_UNKNOWN', 'CREATED'] as const)(
    'BR-SHP-05: a hand-over while the shipment is %s is refused with shipment_in_progress',
    async (status) => {
      await ctx.service.requestHandover(handover);
      if (status === 'CREATION_UNKNOWN') await ctx.shipments.markPendingAs('order-1', status, 'timeout');
      if (status === 'CREATED') await ctx.shipments.markCreated('order-1', { ghnOrderCode: 'GHN9', carrierFee: null });

      const error = await ctx.service.requestHandover(handover).catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(ConflictError);
      expect(error).toMatchObject({ code: 'shipment_in_progress' });
      expect(ctx.outbox.events).toHaveLength(1);
    },
  );

  it('Mục 4.5: cancelling a created shipment asks GHN and marks it cancelled', async () => {
    await ctx.service.requestHandover(handover);
    await ctx.shipments.markCreated('order-1', { ghnOrderCode: 'GHN9', carrierFee: null });

    await expect(ctx.service.cancelShipment('order-1')).resolves.toBe(true);

    expect(ctx.ghn.cancelRequests).toEqual(['GHN9']);
    await expect(ctx.shipments.findByOrderId('order-1')).resolves.toMatchObject({ status: 'CANCELLED' });
  });

  it('BR-ORD-10.1: every shipment but a failed or cancelled one is in progress; no shipment is not [TC-SOPS-014]', async () => {
    await expect(ctx.service.hasShipmentInProgress('order-1')).resolves.toBe(false);
    await ctx.service.requestHandover(handover);
    const row = ctx.shipments.rows.get('order-1')!;
    for (const status of Object.values(ShipmentStatus)) {
      ctx.shipments.rows.set('order-1', { ...row, status });
      await expect(ctx.service.hasShipmentInProgress('order-1')).resolves.toBe(status !== 'CREATION_FAILED' && status !== 'CANCELLED');
    }
  });

  it('T14: only a delivered, returning or returned shipment has a delivery result [TC-SOPS-017]', async () => {
    await expect(ctx.service.hasDeliveryResult('order-1')).resolves.toBe(false);
    await ctx.service.requestHandover(handover);
    const row = ctx.shipments.rows.get('order-1')!;
    for (const status of Object.values(ShipmentStatus)) {
      ctx.shipments.rows.set('order-1', { ...row, status });
      await expect(ctx.service.hasDeliveryResult('order-1')).resolves.toBe(['DELIVERED', 'RETURNING', 'RETURNED'].includes(status));
    }
  });

  it('T14: a shipment that is already cancelled is not cancelled at GHN again [TC-SOPS-008]', async () => {
    await ctx.service.requestHandover(handover);
    await ctx.shipments.markCreated('order-1', { ghnOrderCode: 'GHN9', carrierFee: null });
    await ctx.service.cancelShipment('order-1');

    await expect(ctx.service.cancelShipment('order-1')).resolves.toBe(true);

    expect(ctx.ghn.cancelRequests).toEqual(['GHN9']);
  });

  it('Mục 4.5: a shipment GHN refuses to cancel keeps its status and records why', async () => {
    await ctx.service.requestHandover(handover);
    await ctx.shipments.markCreated('order-1', { ghnOrderCode: 'GHN9', carrierFee: null });
    ctx.ghn.cancelAllowed = false;

    await expect(ctx.service.cancelShipment('order-1')).resolves.toBe(false);

    await expect(ctx.shipments.findByOrderId('order-1')).resolves.toMatchObject({
      status: 'CREATED',
      lastError: 'GHN refused to cancel the shipment',
    });
  });
});
