import { Module } from '@nestjs/common';
import { TwilioWhatsAppClient } from './twilio.client';
import { VonageWhatsAppClient } from './vonage.client';
import { WhatsAppOnboardingClient } from './whatsapp-onboarding.client';
import { WhatsAppClient } from './whatsapp.client';

/** Lightweight export of Graph / Twilio / Vonage clients (no AI / webhook deps). */
@Module({
  providers: [
    WhatsAppClient,
    WhatsAppOnboardingClient,
    TwilioWhatsAppClient,
    VonageWhatsAppClient,
  ],
  exports: [
    WhatsAppClient,
    WhatsAppOnboardingClient,
    TwilioWhatsAppClient,
    VonageWhatsAppClient,
  ],
})
export class WhatsAppClientModule {}
