import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';

export const KEEP_ALIVE_PATH = '/v1/cron/keep-alive';
const REQUEST_TIMEOUT_MS = 10_000;

type KeepAliveSettings = Pick<
  AppConfig,
  | 'NODE_ENV'
  | 'RENDER_EXTERNAL_URL'
  | 'KEEP_ALIVE_URL'
  | 'KEEP_ALIVE_ENABLED'
  | 'KEEP_ALIVE_INTERVAL_MINUTES'
>;

/**
 * The URL to ping, or null when keep-alive is off.
 *
 * On by default only where it's needed: in production on Render (which sets
 * RENDER_EXTERNAL_URL), or wherever KEEP_ALIVE_URL is set. Never in tests.
 */
export function keepAliveTarget(config: KeepAliveSettings): string | null {
  if (config.NODE_ENV === 'test' || config.KEEP_ALIVE_ENABLED === false) {
    return null;
  }
  if (config.KEEP_ALIVE_URL !== undefined) return config.KEEP_ALIVE_URL;
  if (
    config.RENDER_EXTERNAL_URL !== undefined &&
    (config.NODE_ENV === 'production' || config.KEEP_ALIVE_ENABLED === true)
  ) {
    return `${config.RENDER_EXTERNAL_URL.replace(/\/+$/, '')}${KEEP_ALIVE_PATH}`;
  }
  return null;
}

/**
 * Pings the API's own public URL on a timer. The request goes out through
 * the host's front door, so it counts as traffic and the instance doesn't
 * sleep. It can't wake an instance that is already asleep; the first real
 * request does that, and the timer starts again on boot.
 */
@Injectable()
export class KeepAliveService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(KeepAliveService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  onApplicationBootstrap(): void {
    const target = keepAliveTarget(this.config);
    if (target === null) return;

    const everyMs = this.config.KEEP_ALIVE_INTERVAL_MINUTES * 60_000;
    this.timer = setInterval(() => void this.ping(target), everyMs);
    // Don't keep the process alive just for this timer (clean shutdowns).
    this.timer.unref();
    this.logger.log(
      `Keep-alive on: pinging ${target} every ${String(this.config.KEEP_ALIVE_INTERVAL_MINUTES)} minutes`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  /** One ping. Failures are logged, never thrown. */
  async ping(target: string): Promise<boolean> {
    try {
      const response = await fetch(target, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { 'user-agent': 'ordify-keep-alive' },
      });
      if (!response.ok) {
        this.logger.warn(`Keep-alive ping got HTTP ${String(response.status)}`);
        return false;
      }
      this.logger.debug('Keep-alive ping ok');
      return true;
    } catch (error) {
      this.logger.warn(
        `Keep-alive ping failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
