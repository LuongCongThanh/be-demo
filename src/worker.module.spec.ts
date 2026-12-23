import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { AppModule } from '#src/app.module.js';
import { OutboxWorkerModule } from '#src/infrastructure/outbox/outbox-worker.module.js';
import { QueueModule } from '#src/infrastructure/queue/queue.module.js';
import { WorkerModule } from '#src/worker.module.js';

/** Module được import, kể cả module động (`QueueModule.register(...)` trả `{ module: QueueModule }`). */
function importsOf(module: object): unknown[] {
  const imports = (Reflect.getMetadata(MODULE_METADATA.IMPORTS, module) as unknown[] | undefined) ?? [];
  return imports.map((entry) => (entry && typeof entry === 'object' && 'module' in entry ? entry.module : entry));
}

describe('WorkerModule', () => {
  it('ADR 0003: the worker process runs the outbox dispatcher and the queue consumer', () => {
    expect(importsOf(WorkerModule)).toContain(OutboxWorkerModule);
    expect(importsOf(OutboxWorkerModule)).toContain(QueueModule);
  });

  it('ADR 0003: the API process imports neither the outbox worker nor the queue', () => {
    expect(importsOf(AppModule)).not.toContain(OutboxWorkerModule);
    expect(importsOf(AppModule)).not.toContain(QueueModule);
  });
});
