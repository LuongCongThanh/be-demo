import type { Paginated } from '#src/common/pagination/paginate.js';
import type { OrderLineSnapshot, OrderSnapshot } from '#src/modules/returns-refunds/models/order-snapshot.model.js';
import type {
  NewRefund,
  Refund,
  RefundQuery,
  RefundReason,
  RefundRecording,
  RefundSource,
} from '#src/modules/returns-refunds/models/refund.model.js';
import type { NewReturn, ReturnDecision, ReturnReason, ReturnRecord } from '#src/modules/returns-refunds/models/return.model.js';
import { OrderDirectory } from '#src/modules/returns-refunds/services/contracts/order-directory.port.js';
import { RefundRepository } from '#src/modules/returns-refunds/services/contracts/refund.repository.js';
import { ReturnRepository } from '#src/modules/returns-refunds/services/contracts/return.repository.js';

/** Đơn trong bộ nhớ; `locks` ghi lại thứ tự khoá đơn. */
export class InMemoryOrderDirectory extends OrderDirectory {
  readonly locks: string[] = [];
  constructor(readonly orders: OrderSnapshot[]) {
    super();
  }

  async lock(orderId: string): Promise<OrderSnapshot | null> {
    this.locks.push(orderId);
    return this.find(orderId);
  }

  async find(orderId: string): Promise<OrderSnapshot | null> {
    return this.orders.find(({ id }) => id === orderId) ?? null;
  }

  async orderNumbersOf(orderIds: string[]): Promise<Map<string, string>> {
    return new Map(this.orders.filter(({ id }) => orderIds.includes(id)).map(({ id, orderNumber }) => [id, orderNumber]));
  }
}

/** Bảng `returns`, `return_items` trong bộ nhớ: đổi trạng thái có điều kiện như adapter thật. */
export class InMemoryReturnRepository extends ReturnRepository {
  readonly rows = new Map<string, ReturnRecord>();
  constructor(private readonly refunds: InMemoryRefundRepository) {
    super();
  }

  async create({ items, createdById: _createdById, ...input }: NewReturn): Promise<ReturnRecord> {
    const id = `return-${this.rows.size + 1}`;
    return this.save({
      ...input,
      id,
      status: 'RECORDED',
      notes: null,
      receivedAt: null,
      decidedAt: null,
      items: items.map((item, index) => ({ ...item, id: `${id}-item-${index + 1}`, quantityAccepted: null, restock: null, refundAmount: null })),
    });
  }

  save(record: ReturnRecord): ReturnRecord {
    this.rows.set(record.id, record);
    return record;
  }

  async findById(id: string): Promise<ReturnRecord | null> {
    return this.rows.get(id) ?? null;
  }

  lockById(id: string): Promise<ReturnRecord | null> {
    return this.findById(id);
  }

  async findByOrder(orderId: string): Promise<ReturnRecord[]> {
    return [...this.rows.values()].filter((row) => row.orderId === orderId).reverse();
  }

  async updateReason(id: string, reason: ReturnReason): Promise<void> {
    this.save({ ...this.rows.get(id)!, reason });
  }

  async updateNotes(id: string, notes: string): Promise<void> {
    this.save({ ...this.rows.get(id)!, notes });
  }

  async markReceived(id: string, { receivedAt }: { receivedById: string; receivedAt: Date }): Promise<boolean> {
    const row = this.rows.get(id)!;
    if (row.status !== 'RECORDED') return false;
    this.save({ ...row, status: 'RECEIVED', receivedAt });
    return true;
  }

  async decide(id: string, { status, decidedAt, lines }: ReturnDecision): Promise<boolean> {
    const row = this.rows.get(id)!;
    if (row.status !== 'RECEIVED') return false;
    const byId = new Map(lines.map(({ variantId: _variantId, ...line }) => [line.id, line]));
    this.save({ ...row, status, decidedAt, items: row.items.map((item) => ({ ...item, ...byId.get(item.id) })) });
    return true;
  }

  async hasOpen(orderId: string): Promise<boolean> {
    const isOwed = (id: string) => this.refunds.rows.some((refund) => refund.returnId === id && refund.status === 'REQUESTED');
    return (await this.findByOrder(orderId)).some(
      ({ id, status }) => status === 'RECORDED' || status === 'RECEIVED' || (status === 'ACCEPTED' && isOwed(id)),
    );
  }
}

/** Bảng `refunds` trong bộ nhớ. */
export class InMemoryRefundRepository extends RefundRepository {
  rows: Refund[] = [];

  private of({ kind, id }: RefundSource): Refund[] {
    return this.rows.filter((row) => (kind === 'PAYMENT' ? row.paymentId : row.codCollectionId) === id);
  }

  async findOperation(source: RefundSource, reason: RefundReason, returnId: string | null): Promise<Refund | null> {
    return this.of(source).find((row) => row.reason === reason && row.returnId === returnId) ?? null;
  }

  async sumOf(source: RefundSource): Promise<bigint> {
    return this.of(source).reduce((sum, { amount }) => sum + amount, 0n);
  }

  async create({ source, returnId, reason, amount }: NewRefund): Promise<Refund> {
    const refund: Refund = {
      id: `refund-${this.rows.length + 1}`,
      orderId: source.orderId,
      paymentId: source.kind === 'PAYMENT' ? source.id : null,
      codCollectionId: source.kind === 'COD_COLLECTION' ? source.id : null,
      returnId,
      reason,
      amount,
      status: 'REQUESTED',
      gatewayRefundRef: null,
      bankTransferRef: null,
      receivingAccountLast4: null,
      refundedAt: null,
      createdAt: new Date('2027-01-01T00:00:00Z'),
    };
    this.rows.push(refund);
    return refund;
  }

  async findById(id: string): Promise<Refund | null> {
    return this.rows.find((row) => row.id === id) ?? null;
  }

  async findByReturns(returnIds: string[]): Promise<Refund[]> {
    return this.rows.filter(({ returnId }) => returnId !== null && returnIds.includes(returnId));
  }

  async findPage({ page, limit, status, reason }: RefundQuery): Promise<Paginated<Refund>> {
    const data = this.rows.filter((row) => (!status || row.status === status) && (!reason || row.reason === reason));
    return { data, meta: { page, limit, total: data.length, totalPages: 1 } };
  }

  async markRefunded(id: string, { recordedById: _recordedById, ...recording }: RefundRecording & { recordedById: string }): Promise<boolean> {
    const row = this.rows.find((candidate) => candidate.id === id);
    if (row?.status !== 'REQUESTED') return false;
    this.rows = this.rows.map((candidate) => (candidate.id === id ? { ...candidate, ...recording, status: 'REFUNDED' } : candidate));
    return true;
  }
}

/** Nguồn tiền giả thay `PaymentService`: khoản đã nhận theo đơn và theo Thanh toán. */
export class FakeReceipts {
  readonly byOrder = new Map<string, RefundSource>();
  readonly byPayment = new Map<string, RefundSource>();

  async lockOrderReceipt(orderId: string): Promise<RefundSource | null> {
    return this.byOrder.get(orderId) ?? null;
  }

  async lockPaymentReceipt(paymentId: string): Promise<RefundSource | null> {
    return this.byPayment.get(paymentId) ?? null;
  }

  async describePayments(ids: string[]) {
    return new Map(ids.map((id) => [id, { id, orderId: 'order-1', gateway: 'VNPAY' as const, gatewayTxnRef: `txn-${id}` }]));
  }
}

export const DELIVERED_AT = new Date('2027-01-01T00:00:00.000Z');

export function orderLine(overrides: Partial<OrderLineSnapshot> = {}): OrderLineSnapshot {
  return { id: 'line-1', variantId: 'variant-1', listPrice: 200_000n, unitPrice: 200_000n, quantity: 3, voucherDiscount: 0n, ...overrides };
}

export function deliveredOrder(overrides: Partial<OrderSnapshot> = {}): OrderSnapshot {
  return {
    id: 'order-1',
    orderNumber: 'FS2701-AAAAAA',
    status: 'DELIVERED',
    total: 630_000n,
    deliveredAt: DELIVERED_AT,
    items: [orderLine()],
    ...overrides,
  };
}
