import { beforeEach, describe, expect, it } from 'vitest';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { ShipmentOrder } from '#src/modules/fulfillment/models/shipment.model.js';
import { ShipmentCreationService } from '#src/modules/fulfillment/services/shipment-creation.service.js';
import { FakeGhnClient } from '#src/modules/fulfillment/testing/fake-ghn-client.js';
import { InMemoryAdministrativeUnitRepository } from '#src/modules/fulfillment/testing/in-memory-administrative-unit.repository.js';
import { InMemoryGhnWardMappingRepository } from '#src/modules/fulfillment/testing/in-memory-ghn-ward-mapping.repository.js';
import { InMemoryShipmentRepository } from '#src/modules/fulfillment/testing/in-memory-shipment.repository.js';
import { RecordingOutbox } from '#src/modules/fulfillment/testing/recording-outbox.js';

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

const ORDER: ShipmentOrder = {
  orderId: 'order-1',
  orderNumber: 'DH240001',
  contactName: 'Nguyễn Văn A',
  contactPhone: '0901234567',
  provinceCode: '79',
  wardCode: '26740',
  address: '12 Lê Lợi',
  totalWeightGrams: 1_200,
  items: [{ name: 'Áo sơ mi', code: 'SKU-1', quantity: 2, price: 350_000 }],
};

describe('ShipmentCreationService', () => {
  let shipments: InMemoryShipmentRepository;
  let mappings: InMemoryGhnWardMappingRepository;
  let ghn: FakeGhnClient;
  let outbox: RecordingOutbox;
  let service: ShipmentCreationService;

  beforeEach(async () => {
    shipments = new InMemoryShipmentRepository();
    mappings = new InMemoryGhnWardMappingRepository();
    ghn = new FakeGhnClient();
    outbox = new RecordingOutbox();
    const units = new InMemoryAdministrativeUnitRepository(
      [{ code: '79', name: 'Thành phố Hồ Chí Minh', isActive: true }],
      [{ code: '26740', provinceCode: '79', name: 'Phường Sài Gòn', isActive: true }],
    );
    service = new ShipmentCreationService(shipments, units, mappings, ghn, outbox, new InlineTransactionRunner());
    await shipments.startCreation({ orderId: ORDER.orderId, codAmount: 700_000n, handedOverById: 'staff-1' });
  });

  it('BR-SHP-05: sends the order number as client_order_code with the 2-level address and the COD amount', async () => {
    await expect(service.create(ORDER)).resolves.toEqual({ outcome: 'created', ghnOrderCode: 'GHN1' });

    expect(ghn.createRequests).toEqual([
      {
        clientOrderCode: 'DH240001',
        toName: 'Nguyễn Văn A',
        toPhone: '0901234567',
        toAddress: '12 Lê Lợi',
        toWardName: 'Phường Sài Gòn',
        toProvinceName: 'Thành phố Hồ Chí Minh',
        weightGrams: 1_200,
        serviceTypeId: 2,
        codAmount: 700_000,
        items: ORDER.items,
      },
    ]);
    await expect(shipments.findByOrderId(ORDER.orderId)).resolves.toMatchObject({ status: 'CREATED', ghnOrderCode: 'GHN1' });
    expect(shipments.rows.get(ORDER.orderId)?.carrierFee).toBe(22_000n);
    expect(outbox.events).toEqual([
      { type: 'fulfillment.shipment-created', aggregateType: 'order', aggregateId: 'order-1', payload: { orderId: 'order-1' } },
    ]);
  });

  it('BR-SHP-07: an online order collects nothing on delivery', async () => {
    await shipments.markPendingAs(ORDER.orderId, 'CREATION_FAILED', 'x');
    await shipments.startCreation({ orderId: ORDER.orderId, codAmount: 0n, handedOverById: 'staff-1' });

    await service.create(ORDER);

    expect(ghn.createRequests[0]?.codAmount).toBe(0);
  });

  it.each([
    [19_999, 2],
    [20_000, 5],
    [20_001, 5],
  ])('BR-SHP-05: a parcel of %i g uses GHN service type %i', async (totalWeightGrams, serviceTypeId) => {
    await service.create({ ...ORDER, totalWeightGrams });

    expect(ghn.createRequests[0]?.serviceTypeId).toBe(serviceTypeId);
  });

  it('BR-SHP-05: processing the event again returns the shipment already created without calling GHN', async () => {
    await service.create(ORDER);

    await expect(service.create(ORDER)).resolves.toEqual({ outcome: 'created', ghnOrderCode: 'GHN1' });
    expect(ghn.createRequests).toHaveLength(1);
    expect(outbox.events).toHaveLength(1);
  });

  it('BR-SHP-05: a GHN rejection is returned with the GHN message and leaves the failure for the caller to record', async () => {
    ghn.answers.push({ kind: 'rejected', message: 'Sai thông tin Required Note' });

    await expect(service.create(ORDER)).resolves.toEqual({ outcome: 'failed', error: 'Sai thông tin Required Note' });
    await expect(shipments.findByOrderId(ORDER.orderId)).resolves.toMatchObject({ status: 'CREATING' });
    expect(outbox.events).toEqual([]);
  });

  const MAPPING = {
    wardCode: '26740',
    ghnProvinceId: 10,
    ghnProvinceName: 'Hồ Chí Minh',
    ghnWardId: 101,
    ghnWardName: 'P. Sài Gòn',
    verifiedById: 'admin-1',
  };

  it('US-1004: a mapped ward is sent with the names of the GHN catalogue', async () => {
    mappings.rows.set('26740', MAPPING);

    await service.create(ORDER);

    expect(ghn.createRequests[0]).toMatchObject({ toWardName: 'P. Sài Gòn', toProvinceName: 'Hồ Chí Minh' });
  });

  it.each([
    [false, true, true],
    [false, false, undefined],
    [true, true, undefined],
    [true, false, undefined],
  ])('US-1004: mapped %s, rejection maybe about the address %s: ward reported as unmapped %s', async (mapped, mayBeAddress, wardUnmapped) => {
    if (mapped) mappings.rows.set('26740', MAPPING);
    ghn.answers.push({ kind: 'rejected', message: 'USER_ERR_COMMON: sai', mayBeAddress });

    await expect(service.create(ORDER)).resolves.toEqual({ outcome: 'failed', error: 'USER_ERR_COMMON: sai', wardUnmapped });
  });

  it('BR-SHP-05: an unanswered GHN call leaves the shipment creation_unknown and fails for a retry', async () => {
    ghn.answers.push({ kind: 'unavailable', message: 'GHN returned HTTP 503' });

    await expect(service.create(ORDER)).rejects.toBeInstanceOf(UnavailableError);
    await expect(shipments.findByOrderId(ORDER.orderId)).resolves.toMatchObject({
      status: 'CREATION_UNKNOWN',
      lastError: 'GHN returned HTTP 503',
    });

    await expect(service.create(ORDER)).resolves.toEqual({ outcome: 'created', ghnOrderCode: 'GHN1' });
  });

  it('BR-SHP-05: a shipment no longer waiting for creation is skipped without calling GHN', async () => {
    await shipments.markPendingAs(ORDER.orderId, 'CREATION_FAILED', 'Sai số điện thoại');

    await expect(service.create(ORDER)).resolves.toEqual({ outcome: 'skipped' });
    expect(ghn.createRequests).toEqual([]);
  });

  it('BR-SHP-05: a ward missing from the catalogue fails without calling GHN', async () => {
    await expect(service.create({ ...ORDER, wardCode: '99999' })).resolves.toEqual({
      outcome: 'failed',
      error: 'Ward 99999 is not in the administrative catalogue',
    });
    expect(ghn.createRequests).toEqual([]);
  });
});
