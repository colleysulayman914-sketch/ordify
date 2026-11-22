import { Module } from '@nestjs/common';
import { WhatsAppOnboardingClient } from './whatsapp-onboarding.client';
import { WhatsAppClient } from './whatsapp.client';

/** Lightweight export of Graph clients (no AI / webhook deps). */
@Module({
  providers: [WhatsAppClient, WhatsAppOnboardingClient],
  exports: [WhatsAppClient, WhatsAppOnboardingClient],
})
export class WhatsAppClientModule {}
