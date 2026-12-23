import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { OutboxWorker } from '#src/infrastructure/outbox/outbox-worker.service.js';
import { WorkerModule } from '#src/worker.module.js';

/** Tiến trình worker: cùng codebase với API, chạy riêng (`npm run start:worker`, 08-operations). */
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  // SIGTERM/SIGINT: dừng dispatcher, chờ job đang chạy xong rồi đóng kết nối.
  app.enableShutdownHooks();
  // Consumer đã đăng ký trong onModuleInit của module nghiệp vụ trước khi nhận job.
  await app.get(OutboxWorker).start();
  new Logger('Worker').log('Outbox worker started');
}
await bootstrap();
