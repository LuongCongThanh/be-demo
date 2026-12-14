import { Module } from '@nestjs/common';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { PaymentGatewayClient } from '#src/modules/payment/services/contracts/payment-gateway.port.js';
import { PaymentRepository } from '#src/modules/payment/services/contracts/payment.repository.js';
import { ConfiguredPaymentGateways } from '#src/modules/payment/data/gateways/configured-payment-gateways.js';
import { MomoGateway } from '#src/modules/payment/data/gateways/momo/momo.gateway.js';
import { PaymentGatewayConfig } from '#src/modules/payment/data/gateways/payment-gateway-config.js';
import { PrismaPaymentRepository } from '#src/modules/payment/data/prisma/prisma-payment.repository.js';
import { VnpayGateway } from '#src/modules/payment/data/gateways/vnpay/vnpay.gateway.js';

/**
 * Thanh toán online qua VNPay/MoMo (ADR 0004): lần thử, link, xác minh IPN, inbox chống trùng.
 * Chỉ export `PaymentService`; checkout điều phối Đơn hàng, tồn kho và xác nhận thanh toán.
 */
@Module({
  providers: [
    PaymentService,
    PaymentGatewayConfig,
    VnpayGateway,
    MomoGateway,
    ConfiguredPaymentGateways,
    PrismaPaymentRepository,
    { provide: PaymentGatewayClient, useExisting: ConfiguredPaymentGateways },
    { provide: PaymentRepository, useExisting: PrismaPaymentRepository },
  ],
  exports: [PaymentService],
})
export class PaymentModule {}
