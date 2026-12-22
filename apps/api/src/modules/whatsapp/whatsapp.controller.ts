import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import type { VonageInboundMessage } from './vonage';
import { WhatsAppService } from './whatsapp.service';
import type { WhatsAppWebhookPayload } from './whatsapp.types';

type RawBodyRequest = Request & { rawBody?: Buffer };

@Controller('whatsapp')
@SkipThrottle()
export class WhatsAppController {
  constructor(
    private readonly whatsapp: WhatsAppService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('webhook')
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const value = this.whatsapp.verifyChallenge(mode, token, challenge);
    res.status(200).send(value);
  }

  @Post('webhook')
  @HttpCode(200)
  async receive(
    @Req() req: RawBodyRequest,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() payload: WhatsAppWebhookPayload,
  ) {
    const rawBody = req.rawBody;
    if (rawBody === undefined) {
      throw new BadRequestException('Missing raw request body.');
    }
    this.whatsapp.assertSignature(rawBody, signature);
    await this.whatsapp.handleWebhookPayload(payload);
    return { status: 'ok' };
  }

  /**
   * Twilio's "When a message comes in" webhook (form-encoded). Replies go out
   * through Twilio's API, so we answer with an empty TwiML response.
   */
  @Post('twilio/webhook')
  async receiveTwilio(
    @Req() req: Request,
    @Headers('x-twilio-signature') signature: string | undefined,
    @Body() params: Record<string, unknown>,
    @Res() res: Response,
  ) {
    await this.whatsapp.handleTwilioWebhook({
      params: params ?? {},
      signature,
      url:
        this.config.TWILIO_WEBHOOK_URL ??
        `${req.protocol}://${req.get('host') ?? ''}${req.originalUrl}`,
    });
    res.status(200).type('text/xml').send('<Response></Response>');
  }

  /** Vonage Messages API "Inbound" webhook: URL must include ?token=. */
  @Post('vonage/inbound')
  @HttpCode(200)
  async receiveVonage(
    @Query('token') token: unknown,
    @Body() payload: VonageInboundMessage,
  ) {
    await this.whatsapp.handleVonageWebhook({ payload: payload ?? {}, token });
    return { status: 'ok' };
  }

  /** Vonage "Status" webhook (delivered, read...). Acknowledged only. */
  @Post('vonage/status')
  @HttpCode(200)
  vonageStatus(@Query('token') token: unknown) {
    this.whatsapp.assertVonageToken(token);
    return { status: 'ok' };
  }
}
