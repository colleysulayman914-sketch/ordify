import type { ConnectionOptions } from 'bullmq';
import Redis, { type RedisOptions } from 'ioredis';
import type { AppConfig } from '../config';

type RedisSettings = Pick<
  AppConfig,
  'REDIS_URL' | 'REDIS_HOST' | 'REDIS_PORT' | 'REDIS_PASSWORD'
>;

/**
 * Shared Redis options for BullMQ and the boot-time health client.
 *
 * BullMQ and ioredis each declare their own `RedisOptions` shapes. Build once
 * for ioredis, cast for BullMQ — the runtime fields are the same.
 */
export function redisOptions(config: RedisSettings): RedisOptions {
  const base: RedisOptions = { maxRetriesPerRequest: null, lazyConnect: true };

  if (config.REDIS_URL !== undefined) {
    // e.g. redis://red-abc123:6379 (Render internal) or
    // rediss://default:secret@host:6379 (TLS, external).
    const url = new URL(config.REDIS_URL);
    return {
      ...base,
      host: url.hostname,
      port: url.port === '' ? 6379 : Number(url.port),
      ...(url.username !== ''
        ? { username: decodeURIComponent(url.username) }
        : {}),
      ...(url.password !== ''
        ? { password: decodeURIComponent(url.password) }
        : {}),
      ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    };
  }

  return {
    ...base,
    host: config.REDIS_HOST,
    port: config.REDIS_PORT,
    ...(config.REDIS_PASSWORD !== undefined
      ? { password: config.REDIS_PASSWORD }
      : {}),
  };
}

export function redisConnectionOptions(config: AppConfig): ConnectionOptions {
  return redisOptions(config) as ConnectionOptions;
}

export function createRedisClient(config: AppConfig): Redis {
  const client = new Redis(redisOptions(config));
  client.on('error', () => {
    // Boot connect/PING owns the actionable failure message.
  });
  return client;
}
