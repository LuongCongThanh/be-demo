import { Injectable } from '@nestjs/common';
import { OutboxConsumers, type OutboxConsumer } from '#src/infrastructure/outbox/outbox-consumer.port.js';

/** `OutboxConsumers` trong bộ nhớ của tiến trình worker: consumer theo `type`, theo thứ tự đăng ký. */
@Injectable()
export class OutboxConsumerRegistry extends OutboxConsumers {
  private readonly byType = new Map<string, OutboxConsumer[]>();

  register(consumer: OutboxConsumer): void {
    const consumers = this.byType.get(consumer.type) ?? [];
    if (consumers.some((existing) => existing.sideEffect === consumer.sideEffect)) {
      throw new Error(`Outbox consumer already registered for ${consumer.type} / ${consumer.sideEffect}`);
    }
    this.byType.set(consumer.type, [...consumers, consumer]);
  }

  forType(type: string): readonly OutboxConsumer[] {
    return this.byType.get(type) ?? [];
  }
}
