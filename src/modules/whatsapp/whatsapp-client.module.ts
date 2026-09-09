import { Module } from '@nestjs/common';
import { WhatsAppClient } from './whatsapp.client';

/** Lightweight export of Graph send client (no AI / webhook deps). */
@Module({
  providers: [WhatsAppClient],
  exports: [WhatsAppClient],
})
export class WhatsAppClientModule {}
