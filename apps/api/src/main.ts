import './load-env';
import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { env } from './config/env';

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true, bufferLogs: false, logger: process.env.NODE_ENV === 'test' ? ['error'] : undefined });
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '6mb' });
  app.enableCors({ origin: env().CORS_ORIGINS.split(',').map((s) => s.trim()), credentials: true });
  app.setGlobalPrefix('api/v1', { exclude: [] });
  app.enableShutdownHooks();

  if (env().NODE_ENV !== 'production') {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('NOVAVOX API').setDescription('API REST v1 — boutique NOVAVOX').setVersion('1.0').addCookieAuth('nv_at').build(),
    );
    SwaggerModule.setup('api/docs', app, doc, { jsonDocumentUrl: 'api/docs/openapi.json' });
  }
  return app;
}

async function bootstrap() {
  const app = await createApp();
  await app.listen(env().API_PORT);
  new Logger('Bootstrap').log(`API NOVAVOX sur http://localhost:${env().API_PORT}/api/v1 — docs : /api/docs`);
}

if (require.main === module) void bootstrap();
