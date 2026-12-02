import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app/app.module';
import { configureApp } from './app/configure-app';
import { setupOpenApi } from './app/openapi';
import type { AppConfig } from './platform/configuration/app-config';
import { APP_CONFIG } from './platform/configuration/configuration.tokens';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<AppConfig>(APP_CONFIG);
  configureApp(app, { webOrigin: config.webOrigin, trustProxy: config.trustProxy });
  // Close the Prisma connection pool cleanly on SIGTERM/SIGINT.
  app.enableShutdownHooks();
  if (process.env.NODE_ENV !== 'production') {
    setupOpenApi(app);
  }
  // All interfaces, so the platform's proxy can reach the container; PORT wins over API_PORT.
  await app.listen(config.apiPort, '0.0.0.0');
}

void bootstrap();
