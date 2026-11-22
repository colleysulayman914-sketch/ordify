import { Module } from '@nestjs/common';
import { KeepAliveController } from './keep-alive.controller';
import { KeepAliveService } from './keep-alive.service';

/** Stops free hosting from putting the API to sleep. */
@Module({
  controllers: [KeepAliveController],
  providers: [KeepAliveService],
})
export class KeepAliveModule {}
