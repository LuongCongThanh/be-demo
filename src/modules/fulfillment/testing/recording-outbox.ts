import { Outbox, type OutboxEventInput } from '#src/infrastructure/outbox/outbox.port.js';

/** Fake của port Outbox cho spec: giữ sự kiện đã phát theo thứ tự. */
export class RecordingOutbox extends Outbox {
  readonly events: OutboxEventInput[] = [];

  publish(event: OutboxEventInput): Promise<string> {
    this.events.push(event);
    return Promise.resolve(`event-${this.events.length}`);
  }
}
