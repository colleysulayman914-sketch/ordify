import { envSchema } from './env.schema';

const base = {
  NODE_ENV: 'production',
  DATABASE_URL:
    'postgresql://user:pass@ep-cool-name-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require',
  JWT_SECRET: 'x'.repeat(32),
};

describe('envSchema (hosting settings)', () => {
  it('accepts a Redis URL instead of host and port', () => {
    const result = envSchema.safeParse({
      ...base,
      REDIS_URL: 'redis://red-abc123:6379',
    });
    expect(result.success).toBe(true);
  });

  it('accepts host and port without a URL', () => {
    expect(
      envSchema.safeParse({
        ...base,
        REDIS_HOST: 'localhost',
        REDIS_PORT: '6379',
      }).success,
    ).toBe(true);
  });

  it('requires some Redis setting', () => {
    const result = envSchema.safeParse(base);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join('.'))).toEqual(
      expect.arrayContaining(['REDIS_HOST', 'REDIS_PORT']),
    );
  });

  it('rejects a non-Redis URL', () => {
    expect(
      envSchema.safeParse({ ...base, REDIS_URL: 'http://example.com' }).success,
    ).toBe(false);
  });

  it('accepts postgres:// as well as postgresql://', () => {
    expect(
      envSchema.safeParse({
        ...base,
        DATABASE_URL: 'postgres://u:p@host/db',
        REDIS_URL: 'redis://r:6379',
      }).success,
    ).toBe(true);
  });

  it('parses TRUST_PROXY as a boolean', () => {
    const on = envSchema.parse({
      ...base,
      REDIS_URL: 'redis://r:6379',
      TRUST_PROXY: 'true',
    });
    const unset = envSchema.parse({ ...base, REDIS_URL: 'redis://r:6379' });
    expect(on.TRUST_PROXY).toBe(true);
    expect(unset.TRUST_PROXY).toBeUndefined();
  });
});
