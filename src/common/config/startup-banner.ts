import { Logger, type LoggerService } from '@nestjs/common';
import type { AppConfig } from './app-config';

type BannerLogger = Pick<LoggerService, 'log' | 'warn'>;

export function startupBanner(config: AppConfig): readonly string[] {
  return [
    '',
    RULE,
    '  commerce_api',
    '',
    `    environment  : ${config.NODE_ENV}`,
    `    database     : ${describeDatabase(config.DATABASE_URL)}`,
    `    redis        : ${config.REDIS_HOST}:${String(config.REDIS_PORT)}`,
    `    port         : ${String(config.PORT)}`,
    `    log level    : ${config.LOG_LEVEL}`,
    RULE,
    '',
  ];
}

export function logStartupBanner(
  config: AppConfig,
  logger: BannerLogger = new Logger('Bootstrap'),
): void {
  for (const line of startupBanner(config)) {
    logger.log(line);
  }
}

const RULE = '  ' + '─'.repeat(64);

function describeDatabase(url: string): string {
  try {
    const parsed = new URL(url);
    const database = parsed.pathname.replace(/^\//, '') || '(none)';
    return `${parsed.hostname}:${parsed.port || '5432'}/${database}`;
  } catch {
    return '(unparseable)';
  }
}
