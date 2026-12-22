import { Module } from '@nestjs/common';
import { TwilioWhatsAppClient } from './twilio.client';
import { WhatsAppOnboardingClient } from './whatsapp-onboarding.client';
import { WhatsAppClient } from './whatsapp.client';

/** Lightweight export of Graph / Twilio clients (no AI / webhook deps). */
@Module({
  providers: [WhatsAppClient, WhatsAppOnboardingClient, TwilioWhatsAppClient],
  exports: [WhatsAppClient, WhatsAppOnboardingClient, TwilioWhatsAppClient],
})
export class WhatsAppClientModule {}
