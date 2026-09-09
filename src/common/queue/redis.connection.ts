import type { ConnectionOptions } from 'bullmq';
import Redis, { type RedisOptions } from 'ioredis';
import type { AppConfig } from '../config';

/**
 * Shared Redis options for BullMQ and the boot-time health client.
 *
 * BullMQ and ioredis each declare their own `RedisOptions` shapes. Build once
 * for ioredis, cast for BullMQ — the runtime fields are the same.
 */
function redisOptions(config: AppConfig): RedisOptions {
  return {
    host: config.REDIS_HOST,
    port: config.REDIS_PORT,
    ...(config.REDIS_PASSWORD !== undefined
      ? { password: config.REDIS_PASSWORD }
      : {}),
    maxRetriesPerRequest: null,
    lazyConnect: true,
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
