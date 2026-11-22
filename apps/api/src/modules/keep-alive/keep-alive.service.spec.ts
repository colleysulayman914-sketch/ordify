import type { AppConfig } from '../../common/config';
import { KeepAliveController } from './keep-alive.controller';
import { KeepAliveService, keepAliveTarget } from './keep-alive.service';

const base = {
  NODE_ENV: 'production',
  RENDER_EXTERNAL_URL: undefined,
  KEEP_ALIVE_URL: undefined,
  KEEP_ALIVE_ENABLED: undefined,
  KEEP_ALIVE_INTERVAL_MINUTES: 14,
} as const;

describe('keepAliveTarget', () => {
  it('pings its own Render URL in production', () => {
    expect(
      keepAliveTarget({
        ...base,
        RENDER_EXTERNAL_URL: 'https://ordify.onrender.com/',
      }),
    ).toBe('https://ordify.onrender.com/v1/cron/keep-alive');
  });

  it('is off without a URL, in local development, in tests, or when disabled', () => {
    expect(keepAliveTarget(base)).toBeNull();
    expect(
      keepAliveTarget({
        ...base,
        NODE_ENV: 'development',
        RENDER_EXTERNAL_URL: 'https://ordify.onrender.com',
      }),
    ).toBeNull();
    expect(
      keepAliveTarget({
        ...base,
        NODE_ENV: 'test',
        KEEP_ALIVE_URL: 'https://example.com/ping',
      }),
    ).toBeNull();
    expect(
      keepAliveTarget({
        ...base,
        RENDER_EXTERNAL_URL: 'https://ordify.onrender.com',
        KEEP_ALIVE_ENABLED: false,
      }),
    ).toBeNull();
  });

  it('uses KEEP_ALIVE_URL as given', () => {
    expect(
      keepAliveTarget({ ...base, KEEP_ALIVE_URL: 'https://api.example.com/x' }),
    ).toBe('https://api.example.com/x');
  });
});

describe('KeepAliveService', () => {
  const config = {
    ...base,
    RENDER_EXTERNAL_URL: 'https://ordify.onrender.com',
  } as unknown as AppConfig;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('pings every 14 minutes after boot and stops on shutdown', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, status: 200 } as Response);
    const service = new KeepAliveService(config);

    service.onApplicationBootstrap();
    expect(fetchSpy).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(14 * 60_000);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      'https://ordify.onrender.com/v1/cron/keep-alive',
    );

    await jest.advanceTimersByTimeAsync(14 * 60_000);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    service.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('never throws when a ping fails', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('network down'));
    const service = new KeepAliveService(config);
    await expect(service.ping('https://x.test')).resolves.toBe(false);
  });

  it('does nothing when keep-alive is off', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new KeepAliveService({
      ...base,
      NODE_ENV: 'development',
    } as unknown as AppConfig);
    service.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('KeepAliveController', () => {
  it('answers without touching the database', () => {
    expect(new KeepAliveController().keepAlive()).toMatchObject({
      status: 'ok',
      uptimeSeconds: expect.any(Number),
    });
  });
});
