import { Injectable } from '@nestjs/common';
import { PaymentGatewayClient, type PaymentLinkRequest, type PaymentLookup } from '#src/modules/payment/services/contracts/payment-gateway.port.js';
import type { GatewayPaymentResult, PaymentGatewayName } from '#src/modules/payment/models/payment.model.js';
import { MomoGateway } from '#src/modules/payment/data/gateways/momo/momo.gateway.js';
import { VnpayGateway } from '#src/modules/payment/data/gateways/vnpay/vnpay.gateway.js';

/** Chọn adapter theo Cổng người mua chọn ở từng lần thử. */
@Injectable()
export class ConfiguredPaymentGateways extends PaymentGatewayClient {
  constructor(
    private readonly vnpay: VnpayGateway,
    private readonly momo: MomoGateway,
  ) {
    super();
  }

  async createPaymentLink(gateway: PaymentGatewayName, request: PaymentLinkRequest): Promise<string> {
    return gateway === 'VNPAY' ? this.vnpay.createPaymentLink(request) : this.momo.createPaymentLink(request);
  }

  verifyNotification(gateway: PaymentGatewayName, payload: unknown): GatewayPaymentResult {
    return gateway === 'VNPAY' ? this.vnpay.verifyNotification(payload) : this.momo.verifyNotification(payload);
  }

  queryPayment(gateway: PaymentGatewayName, lookup: PaymentLookup): Promise<GatewayPaymentResult> {
    return gateway === 'VNPAY' ? this.vnpay.queryPayment(lookup) : this.momo.queryPayment(lookup);
  }
}
