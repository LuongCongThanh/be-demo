import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '#src/app.module.js';
import { configureApp } from '#src/bootstrap/configure-app.js';
import { setupSwagger } from '#src/bootstrap/openapi.js';
import { buildCorsOptions } from '#src/bootstrap/cors.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  app.enableShutdownHooks();
  setupSwagger(app);

  const configService = app.get(ConfigService);
  // FE chạy khác origin (vd. localhost:3000) → cần CORS. Không set FRONTEND_URL
  // thì không bật CORS (chỉ cho phép same-origin).
  const frontendUrl = configService.get<string>('FRONTEND_URL');
  if (frontendUrl) {
    app.enableCors(buildCorsOptions(frontendUrl));
  }

  await app.listen(configService.get('PORT', 8080));
}
await bootstrap();
