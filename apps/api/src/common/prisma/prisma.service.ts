import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_CONFIG, type AppConfig } from '../config';
import { PrismaClient } from '../../generated/prisma/client';

/**
 * Single PrismaClient for the process. Prisma 7 talks to Postgres through
 * `@prisma/adapter-pg` — there is no schema-level `url`.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const connectionString = config.DATABASE_URL;
    const schema = schemaOf(connectionString);

    super({
      adapter: new PrismaPg(
        {
          connectionString,
          // Only set search_path for a non-default schema: connection poolers
          // such as Neon's (PgBouncer) reject this startup parameter.
          ...(schema !== 'public'
            ? { options: `-c search_path="${schema}"` }
            : {}),
        },
        { schema },
      ),
      log: ['warn', 'error'],
    });
  }

  /**
   * Prove reachability at boot. Do not replace with `$connect()` — under a
   * driver adapter it can succeed without opening a socket.
   */
  async onModuleInit(): Promise<void> {
    await this.$queryRaw`SELECT 1`;
    this.logger.log('Connected to Postgres');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log('Disconnected from Postgres');
  }
}

function schemaOf(connectionString: string): string {
  return new URL(connectionString).searchParams.get('schema') ?? 'public';
}
