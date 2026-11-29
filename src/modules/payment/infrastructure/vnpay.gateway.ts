import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InvalidInputError, UnavailableError } from '#src/common/errors/business-errors.js';
import type {
  PaymentLinkRequest,
  PaymentLookup,
} from '#src/modules/payment/application/ports/payment-gateway.client.js';
import type { GatewayPaymentResult } from '#src/modules/payment/domain/payment.model.js';
import { isRecord, postJson, scalar } from '#src/modules/payment/infrastructure/gateway-http.js';
import { dedupKey } from '#src/modules/payment/infrastructure/gateway-signature.js';
import { PaymentGatewayConfig } from '#src/modules/payment/infrastructure/payment-gateway-config.js';
import {
  signQuerydrRequest,
  signVnpayParams,
  verifyQuerydrResponse,
  verifyVnpayParams,
  vnpayAmount,
  vnpayDate,
  vnpayStatus,
  type VnpayParams,
} from '#src/modules/payment/infrastructure/vnpay-protocol.js';

const PAYMENT_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const API_URL = 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction';

@Injectable()
export class VnpayGateway {
  constructor(private readonly config: PaymentGatewayConfig) {}

  createPaymentLink(request: PaymentLinkRequest): string {
    const secret = this.config.required('VNPAY_HASH_SECRET');
    const params: VnpayParams = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: this.config.required('VNPAY_TMN_CODE'),
      vnp_Amount: (request.amount * 100n).toString(),
      vnp_CurrCode: 'VND',
      vnp_TxnRef: request.gatewayTxnRef,
      vnp_OrderInfo: `Thanh toan don hang ${request.orderNumber}`,
      vnp_OrderType: 'other',
      vnp_Locale: 'vn',
      vnp_ReturnUrl: this.config.returnUrl(request.paymentId),
      vnp_IpAddr: request.clientIp,
      vnp_CreateDate: vnpayDate(request.createdAt),
      vnp_ExpireDate: vnpayDate(request.expiresAt),
    };
    const url = this.config.absoluteUrl('VNPAY_PAYMENT_URL', PAYMENT_URL);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    url.searchParams.set('vnp_SecureHash', signVnpayParams(params, secret));
    return url.toString();
  }

  /** IPN VNPay gửi dạng query string (GET); `payload` là object các tham số đó. */
  verifyNotification(payload: unknown): GatewayPaymentResult {
    const params = toParams(payload);
    if (
      params.vnp_TmnCode !== this.config.required('VNPAY_TMN_CODE') ||
      !verifyVnpayParams(params, this.config.required('VNPAY_HASH_SECRET'))
    ) {
      throw new InvalidInputError('VNPay notification signature is invalid');
    }
    const gatewayTxnRef = params.vnp_TxnRef;
    if (!gatewayTxnRef) throw new InvalidInputError('VNPay notification is missing vnp_TxnRef');
    const transactionStatus = params.vnp_TransactionStatus ?? '';
    return result(gatewayTxnRef, params.vnp_TransactionNo, transactionStatus, params.vnp_Amount, {
      status: vnpayStatus(transactionStatus, params.vnp_ResponseCode),
    });
  }

  /** querydr: JSON, chữ ký chuỗi `|` (khác URL thanh toán); xác minh chữ ký phản hồi. */
  async queryPayment(lookup: PaymentLookup): Promise<GatewayPaymentResult> {
    const secret = this.config.required('VNPAY_HASH_SECRET');
    const tmnCode = this.config.required('VNPAY_TMN_CODE');
    const request: VnpayParams = {
      vnp_RequestId: randomUUID().replaceAll('-', ''),
      vnp_Version: '2.1.0',
      vnp_Command: 'querydr',
      vnp_TmnCode: tmnCode,
      vnp_TxnRef: lookup.gatewayTxnRef,
      vnp_OrderInfo: `Truy van don hang ${lookup.orderNumber}`,
      vnp_TransactionDate: vnpayDate(lookup.createdAt),
      vnp_CreateDate: vnpayDate(new Date()),
      vnp_IpAddr: '127.0.0.1',
    };
    request.vnp_SecureHash = signQuerydrRequest(request, secret);
    const response = toParams(
      await postJson(this.config.absoluteUrl('VNPAY_API_URL', API_URL).toString(), request, 'VNPay'),
    );
    if (!verifyQuerydrResponse(response, secret)) {
      throw new UnavailableError('VNPay query response signature is invalid');
    }
    if (response.vnp_TmnCode !== tmnCode || response.vnp_TxnRef !== lookup.gatewayTxnRef) {
      throw new UnavailableError('VNPay query response does not match the payment');
    }
    // 91: VNPay chưa có giao dịch (người mua chưa trả) → vẫn chờ. Mã khác 00: không kết luận được.
    if (response.vnp_ResponseCode === '91') {
      return result(lookup.gatewayTxnRef, undefined, 'NOT_FOUND', undefined, { status: 'PENDING' });
    }
    if (response.vnp_ResponseCode !== '00') {
      throw new UnavailableError(`VNPay query failed with code ${response.vnp_ResponseCode ?? 'unknown'}`);
    }
    const transactionStatus = response.vnp_TransactionStatus ?? '';
    return result(lookup.gatewayTxnRef, response.vnp_TransactionNo, transactionStatus, response.vnp_Amount, {
      status: vnpayStatus(transactionStatus),
    });
  }
}

/** IPN và querydr của cùng kết quả cho ra cùng `dedupKey` (không gồm `vnp_ResponseCode`, khác nghĩa giữa hai bên). */
function result(
  gatewayTxnRef: string,
  transactionNo: string | undefined,
  transactionStatus: string,
  rawAmount: string | undefined,
  outcome: Pick<GatewayPaymentResult, 'status'>,
): GatewayPaymentResult {
  // Số tiền bắt buộc khi đã thu (để so với tổng đơn, BR-PAY-04); khi chờ/thất bại có thì đọc, không có thì bỏ.
  const amount = outcome.status === 'CAPTURED' || rawAmount ? vnpayAmount(rawAmount) : undefined;
  return {
    gatewayTxnRef,
    dedupKey: dedupKey('VNPAY', gatewayTxnRef, transactionNo ?? '', transactionStatus),
    ...outcome,
    ...(amount !== undefined ? { amountCaptured: amount } : {}),
    ...(transactionNo ? { gatewayTxnId: transactionNo } : {}),
  };
}

function toParams(payload: unknown): VnpayParams {
  if (!isRecord(payload)) throw new InvalidInputError('VNPay payload is invalid');
  const params: VnpayParams = {};
  for (const [key, value] of Object.entries(payload)) {
    const text = scalar(value);
    if (text !== undefined) params[key] = text;
  }
  return params;
}
