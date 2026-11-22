import { Controller, Get, Header } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';

/**
 * GET /v1/cron/keep-alive — a cheap request that keeps the instance awake.
 *
 * Called by the API itself every 14 minutes (KeepAliveService), and safe to
 * call from an external pinger such as cron-job.org or UptimeRobot. It
 * deliberately doesn't touch the database or Redis, so pings don't keep the
 * Neon database awake or use its compute hours.
 */
@Controller('cron')
@SkipThrottle()
export class KeepAliveController {
  @Get('keep-alive')
  @Header('Cache-Control', 'no-store')
  keepAlive(): { status: 'ok'; uptimeSeconds: number } {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }
}
