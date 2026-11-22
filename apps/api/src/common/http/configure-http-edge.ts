import { ValidationPipe, VersioningType } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import type { AppConfig } from '../config';
import { correlationIdMiddleware } from './correlation-id.middleware';

/**
 * Adapter half of the HTTP edge (helmet, CORS, versioning, ValidationPipe).
 * DI half (filter, throttler) lives in HttpModule.
 */
export function configureHttpEdge(
  app: INestApplication,
  config: AppConfig,
): void {
  // Behind Render's proxy, read the real client IP from X-Forwarded-For so
  // rate limiting is per customer, not per proxy.
  if (config.TRUST_PROXY === true) {
    (
      app.getHttpAdapter().getInstance() as {
        set: (k: string, v: unknown) => void;
      }
    ).set('trust proxy', 1);
  }

  app.use(correlationIdMiddleware);
  app.use(helmet());

  const origins = parseOrigins(config.CORS_ORIGINS);
  if (origins.length > 0) {
    app.enableCors({ origin: origins, credentials: true });
  }

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
}

export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}
