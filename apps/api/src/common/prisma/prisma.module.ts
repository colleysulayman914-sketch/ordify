import { Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/**
 * Not `@Global()`. Modules that talk to Postgres import PrismaModule explicitly
 * so "who touches the database?" is readable from the import graph.
 */
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
