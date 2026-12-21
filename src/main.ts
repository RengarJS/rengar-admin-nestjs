import type { Server } from 'node:http';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { resolveAppEnv } from './config/env.loader.js';
import type { EnvConfig } from './config/env.schema.js';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const appEnv = resolveAppEnv();
  logger.log(`Current environment: ${appEnv}`);

  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);
  const host = configService.get('API_HOST', { infer: true });
  const port = configService.get('API_PORT', { infer: true });

  const server = app.getHttpServer() as Server;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  await app.listen(port, host);
  logger.log(`Server listening on http://${host}:${port}`);
  logger.log(`Swagger UI available at http://${host}:${port}/docs`);
}

await bootstrap();
