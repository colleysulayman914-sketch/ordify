import { redisOptions } from './redis.connection';

const none = {
  REDIS_URL: undefined,
  REDIS_HOST: undefined,
  REDIS_PORT: undefined,
  REDIS_PASSWORD: undefined,
};

describe('redisOptions', () => {
  it('uses host and port when there is no URL', () => {
    expect(
      redisOptions({ ...none, REDIS_HOST: 'localhost', REDIS_PORT: 6379 }),
    ).toMatchObject({
      host: 'localhost',
      port: 6379,
      maxRetriesPerRequest: null,
    });
  });

  it('reads a Render internal URL', () => {
    const options = redisOptions({
      ...none,
      REDIS_URL: 'redis://red-abc123:6379',
    });
    expect(options).toMatchObject({ host: 'red-abc123', port: 6379 });
    expect(options.tls).toBeUndefined();
    expect(options.password).toBeUndefined();
  });

  it('turns on TLS and credentials for rediss:// URLs', () => {
    expect(
      redisOptions({
        ...none,
        REDIS_URL: 'rediss://default:s%40cret@redis.example.com:6380',
      }),
    ).toMatchObject({
      host: 'redis.example.com',
      port: 6380,
      username: 'default',
      password: 's@cret',
      tls: {},
    });
  });

  it('prefers the URL over host and port', () => {
    expect(
      redisOptions({
        ...none,
        REDIS_URL: 'redis://red-xyz:6379',
        REDIS_HOST: 'localhost',
        REDIS_PORT: 1234,
      }),
    ).toMatchObject({ host: 'red-xyz', port: 6379 });
  });
});
