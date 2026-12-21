import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';

export function buildSwaggerDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Rengar Admin API')
    .setDescription('Rengar Admin NestJS 后台管理服务')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();

  return SwaggerModule.createDocument(app, config);
}

export function configureApp(app: INestApplication): void {
  app.enableCors({
    origin: true,
    credentials: true,
    methods: '*',
    allowedHeaders: '*',
  });

  app.enableShutdownHooks();

  SwaggerModule.setup('docs', app, () => buildSwaggerDocument(app));
}
