import { Module } from '@nestjs/common';
import { PaymentService } from '#src/modules/payment/application/payment.service.js';
import { PaymentGatewayClient } from '#src/modules/payment/application/ports/payment-gateway.client.js';
import { PaymentRepository } from '#src/modules/payment/application/ports/payment.repository.js';
import { ConfiguredPaymentGateways } from '#src/modules/payment/infrastructure/configured-payment-gateways.js';
import { MomoGateway } from '#src/modules/payment/infrastructure/momo.gateway.js';
import { PaymentGatewayConfig } from '#src/modules/payment/infrastructure/payment-gateway-config.js';
import { PrismaPaymentRepository } from '#src/modules/payment/infrastructure/prisma-payment.repository.js';
import { VnpayGateway } from '#src/modules/payment/infrastructure/vnpay.gateway.js';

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
