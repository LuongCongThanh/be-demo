import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** Mỗi test chạy trong một giao dịch trên DB `_test` đã migrate rồi ROLLBACK, không để lại gì. */
describe('Returns and refunds migration (e2e)', () => {
  let db: Client;
  let userId: string;

  beforeEach(async () => {
    db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    await db.query('BEGIN');
    userId = randomUUID();
    await db.query(`INSERT INTO users (id, email, role, updated_at) VALUES ($1, $2, 'STAFF', now())`, [userId, `${userId}@migration.e2e-test.local`]);
  });

  afterEach(async () => {
    await db.query('ROLLBACK');
    await db.end();
  });

  async function insert(table: string, values: Record<string, unknown>): Promise<string> {
    const row = { id: randomUUID(), updated_at: new Date(), ...values };
    const columns = Object.keys(row);
    await db.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row));
    return row.id;
  }
  const order = (values: object = {}) =>
    insert('orders', {
      order_number: randomUUID().slice(0, 20),
      status: 'DELIVERED',
      contact_name: 'n',
      contact_phone: '0999000000',
      shipping_province_code: '79',
      shipping_ward_code: '26740',
      shipping_address: 'a',
      subtotal: 1,
      shipping_fee: 0,
      total: 1,
      total_weight_grams: 1,
      ...values,
    });
  const payment = (orderId: string) =>
    insert('payments', {
      order_id: orderId,
      gateway: 'MOMO',
      gateway_txn_ref: randomUUID(),
      amount_requested: 1,
      payment_url_expires_at: new Date(),
    });
  const collection = (orderId: string) => insert('cod_collections', { order_id: orderId, amount: 1 });
  const returned = (orderId: string) => insert('returns', { order_id: orderId, channel: 'ZALO', reason: 'DEFECTIVE', created_by: userId });

  /** Câu lệnh vi phạm phải bị từ chối bởi đúng ràng buộc; SAVEPOINT để giao dịch của test còn dùng được. */
  async function rejects(constraint: string, run: () => Promise<unknown>): Promise<void> {
    await db.query('SAVEPOINT attempt');
    await expect(run()).rejects.toMatchObject({ constraint });
    await db.query('ROLLBACK TO SAVEPOINT attempt');
  }

  it('BR-REF-01, BR-REF-04: a refund has one source, a positive amount, a return only for RETURN_ACCEPTED, and COD only for returns [TC-RTN-017]', async () => {
    const orderId = await order();
    const [paymentId, codId, returnId] = [await payment(orderId), await collection(orderId), await returned(orderId)];
    const refund = (values: object) => insert('refunds', { order_id: orderId, amount: 1, reason: 'ORDER_CANCELLED', ...values });

    await rejects('refunds_source_ck', () => refund({}));
    await rejects('refunds_source_ck', () =>
      refund({ payment_id: paymentId, cod_collection_id: codId, reason: 'RETURN_ACCEPTED', return_id: returnId }),
    );
    await rejects('refunds_amount_ck', () => refund({ payment_id: paymentId, amount: 0 }));
    await rejects('refunds_return_reason_ck', () => refund({ payment_id: paymentId, return_id: returnId }));
    await rejects('refunds_return_reason_ck', () => refund({ payment_id: paymentId, reason: 'RETURN_ACCEPTED' }));
    await rejects('refunds_cod_reason_ck', () => refund({ cod_collection_id: codId }));
  });

  it('BR-REF-03, BR-REF-04: a refunded row needs the reference of its source, who and when; the account keeps 4 digits only [TC-RTN-017]', async () => {
    const orderId = await order();
    const [paymentId, codId, returnId] = [await payment(orderId), await collection(orderId), await returned(orderId)];
    const done = { order_id: orderId, amount: 1, status: 'REFUNDED', refunded_at: new Date(), recorded_by: userId };
    const online = { ...done, payment_id: paymentId, reason: 'ORDER_CANCELLED' };
    const cod = { ...done, cod_collection_id: codId, reason: 'RETURN_ACCEPTED', return_id: returnId };

    await rejects('refunds_refunded_ck', () => insert('refunds', online));
    await rejects('refunds_refunded_ck', () => insert('refunds', { ...online, gateway_refund_ref: 'r', recorded_by: null }));
    await rejects('refunds_refunded_ck', () => insert('refunds', { ...online, gateway_refund_ref: 'r', refunded_at: null }));
    await rejects('refunds_refunded_ck', () => insert('refunds', { ...cod, bank_transfer_ref: 'r' }));
    await rejects('refunds_refunded_ck', () => insert('refunds', { ...cod, receiving_account_last4: '6789' }));
    await rejects('refunds_receiving_account_last4_ck', () => insert('refunds', { ...cod, bank_transfer_ref: 'r', receiving_account_last4: '67a9' }));
    await insert('refunds', { ...online, gateway_refund_ref: 'r' });
    await insert('refunds', { ...cod, bank_transfer_ref: 'r', receiving_account_last4: '6789' });

    const columns = await db.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'refunds' AND column_name ~ 'account|holder|bank'  ORDER BY column_name`,
    );
    expect(columns.rows.map(({ column_name }) => column_name)).toEqual(['bank_transfer_ref', 'receiving_account_last4']);
  });

  it('BR-REF-06: one refund per operation and source, while two orders can have the same reason [TC-RTN-017]', async () => {
    const [first, second] = [await order(), await order()];
    const cancelled = (orderId: string, paymentId: string) =>
      insert('refunds', { order_id: orderId, payment_id: paymentId, amount: 1, reason: 'ORDER_CANCELLED' });
    const paymentId = await payment(first);
    await cancelled(first, paymentId);
    await rejects('refunds_payment_operation_key', () => cancelled(first, paymentId));
    await cancelled(second, await payment(second));

    const cod = {
      order_id: first,
      cod_collection_id: await collection(first),
      return_id: await returned(first),
      amount: 1,
      reason: 'RETURN_ACCEPTED',
    };
    await insert('refunds', cod);
    await rejects('refunds_cod_collection_operation_key', () => insert('refunds', cod));
  });

  it('US-607: only an order with goods to put back can be marked as restocked [TC-RTN-017]', async () => {
    const restocked_at = new Date();
    await order({ status: 'RETURNED_TO_SENDER', restocked_at });
    await order({ status: 'CANCELLED', goods_at_cancel: 'NOT_LEFT_WAREHOUSE', restocked_at });
    await rejects('orders_restocked_at_ck', () => order({ status: 'CANCELLED', restocked_at }));
    await rejects('orders_restocked_at_ck', () => order({ status: 'CANCELLED', goods_at_cancel: 'LOST_OR_DAMAGED', restocked_at }));
    await rejects('orders_restocked_at_ck', () => order({ status: 'DELIVERED', restocked_at }));
  });
});
