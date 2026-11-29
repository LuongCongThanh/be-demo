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
import {
  momoAmount,
  momoExpireMinutes,
  momoStatus,
  signMomoCreate,
  signMomoQuery,
  verifyMomoNotification,
  type MomoFields,
} from '#src/modules/payment/infrastructure/momo-protocol.js';
import { PaymentGatewayConfig } from '#src/modules/payment/infrastructure/payment-gateway-config.js';

const ENDPOINT = 'https://test-payment.momo.vn';

@Injectable()
export class MomoGateway {
  constructor(private readonly config: PaymentGatewayConfig) {}

  async createPaymentLink(request: PaymentLinkRequest, now = new Date()): Promise<string> {
    const partnerCode = this.config.required('MOMO_PARTNER_CODE');
    const fields: MomoFields = {
      accessKey: this.config.required('MOMO_ACCESS_KEY'),
      amount: request.amount.toString(),
      extraData: '',
      ipnUrl: this.config.ipnUrl('MOMO'),
      orderId: request.gatewayTxnRef,
      orderInfo: `Thanh toan don hang ${request.orderNumber}`,
      partnerCode,
      redirectUrl: this.config.returnUrl(request.paymentId),
      // requestId mới mỗi lần gọi; orderId giữ mã lần thử. MoMo từ chối orderId đã tạo link: khi đó lần thử
      // này không lấy lại được link (503), người mua tạo lần thử mới nếu còn trước phút 7.
      requestId: randomUUID(),
      requestType: 'captureWallet',
    };
    const amount = Number(request.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new InvalidInputError('MoMo amount is out of range');
    const { accessKey: _accessKey, ...body } = fields;
    const response = await postJson(
      this.url('/v2/gateway/api/create'),
      {
        ...body,
        amount,
        lang: 'vi',
        orderExpireTime: momoExpireMinutes(request.expiresAt, now),
        signature: signMomoCreate(fields, this.config.required('MOMO_SECRET_KEY')),
      },
      'MoMo',
    );
    if (
      scalar(response.resultCode) !== '0' ||
      response.partnerCode !== partnerCode ||
      response.orderId !== request.gatewayTxnRef ||
      scalar(response.amount) !== fields.amount
    ) {
      throw new UnavailableError('MoMo could not create the payment link');
    }
    return checkedPayUrl(response.payUrl);
  }

  verifyNotification(payload: unknown): GatewayPaymentResult {
    const values = toFields(payload);
    const accessKey = this.config.required('MOMO_ACCESS_KEY');
    if (!verifyMomoNotification(values, accessKey, this.config.required('MOMO_SECRET_KEY'))) {
      throw new InvalidInputError('MoMo notification signature is invalid');
    }
    if (values.partnerCode !== this.config.required('MOMO_PARTNER_CODE')) {
      throw new InvalidInputError('MoMo notification belongs to a different merchant');
    }
    return toResult(values);
  }

  /**
   * Hỏi trạng thái giao dịch. Phản hồi đi qua HTTPS tới endpoint đã cấu hình và được đối chiếu merchant,
   * mã giao dịch; định dạng chữ ký phản hồi chưa được xác nhận nên không dùng để quyết định.
   */
  async queryPayment(lookup: PaymentLookup): Promise<GatewayPaymentResult> {
    const partnerCode = this.config.required('MOMO_PARTNER_CODE');
    const requestId = randomUUID();
    const fields = {
      accessKey: this.config.required('MOMO_ACCESS_KEY'),
      orderId: lookup.gatewayTxnRef,
      partnerCode,
      requestId,
    };
    const response = toFields(
      await postJson(
        this.url('/v2/gateway/api/query'),
        {
          partnerCode,
          requestId,
          orderId: lookup.gatewayTxnRef,
          lang: 'vi',
          signature: signMomoQuery(fields, this.config.required('MOMO_SECRET_KEY')),
        },
        'MoMo',
      ),
    );
    if (response.partnerCode !== partnerCode || response.orderId !== lookup.gatewayTxnRef) {
      throw new UnavailableError('MoMo query response does not match the payment');
    }
    return toResult(response);
  }

  private url(path: string): string {
    return new URL(path, this.config.absoluteUrl('MOMO_ENDPOINT', ENDPOINT)).toString();
  }
}

function toResult(values: MomoFields): GatewayPaymentResult {
  const gatewayTxnRef = values.orderId;
  const resultCode = values.resultCode;
  if (!gatewayTxnRef || resultCode === undefined) throw new InvalidInputError('MoMo payload is missing payment fields');
  const status = momoStatus(resultCode);
  const amount = status === 'CAPTURED' || values.amount ? momoAmount(values.amount) : undefined;
  const transId = values.transId && values.transId !== '0' ? values.transId : undefined;
  return {
    gatewayTxnRef,
    dedupKey: dedupKey('MOMO', gatewayTxnRef, transId ?? '', resultCode),
    status,
    ...(amount !== undefined ? { amountCaptured: amount } : {}),
    ...(transId ? { gatewayTxnId: transId } : {}),
  };
}

function toFields(payload: unknown): MomoFields {
  if (!isRecord(payload)) throw new InvalidInputError('MoMo payload is invalid');
  const fields: MomoFields = {};
  for (const [key, value] of Object.entries(payload)) {
    const text = scalar(value);
    if (text !== undefined) fields[key] = text;
  }
  return fields;
}

function checkedPayUrl(value: unknown): string {
  try {
    const url = new URL(String(value));
    if (url.protocol === 'https:' && (url.hostname === 'momo.vn' || url.hostname.endsWith('.momo.vn'))) {
      return url.toString();
    }
  } catch {
    // rơi xuống lỗi chung
  }
  throw new UnavailableError('MoMo returned an invalid payment link');
}
