import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { GhnWebhookAckDto, GhnWebhookDto, parseGhnWebhook } from '#src/modules/fulfillment/api/dto/ghn-webhook.dto.js';
import { GHN_WEBHOOK_SECRET_HEADER, GhnWebhookSecretGuard } from '#src/modules/fulfillment/api/guards/ghn-webhook-secret.guard.js';
import { storedGhnPayload } from '#src/modules/fulfillment/models/shipment-event.model.js';
import { ShipmentEventService } from '#src/modules/fulfillment/services/shipment-event.service.js';

/**
 * Callback trạng thái đơn của GHN (fulfillment §4, §5.2): lưu sự kiện rồi trả 200 ngay; worker áp dụng sau. Không chịu
 * giới hạn chung (05-auth-security §7): GHN gửi theo lô và tự thử lại khi bị từ chối tạm thời.
 */
@ApiTags(API_TAGS.CALLBACK_GHN.name)
@Controller('webhooks/ghn')
@SkipThrottle()
@UseGuards(GhnWebhookSecretGuard)
export class GhnWebhookController {
  constructor(private readonly events: ShipmentEventService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive a GHN order status callback, store it once and apply it in the background' })
  @ApiHeader({ name: GHN_WEBHOOK_SECRET_HEADER, required: true, description: 'Shared secret configured as a GHN custom header' })
  @ApiBody({ type: GhnWebhookDto })
  @ApiOkResponse({ type: GhnWebhookAckDto })
  @ApiErrorResponses([400, 'OrderCode, Status or Time is missing or invalid'], [401, 'Missing or wrong GHN webhook secret'])
  async receive(@Body() body: Record<string, unknown>): Promise<GhnWebhookAckDto> {
    const webhook = parseGhnWebhook(body);
    await this.events.receiveWebhook(webhook.orderCode, {
      ghnStatus: webhook.status,
      occurredAt: webhook.occurredAt,
      payload: storedGhnPayload(webhook.body),
    });
    return { received: true };
  }
}
