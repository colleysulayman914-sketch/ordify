import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { WhatsAppService } from './whatsapp.service';
import type { WhatsAppWebhookPayload } from './whatsapp.types';

type RawBodyRequest = Request & { rawBody?: Buffer };

@Controller('whatsapp')
@SkipThrottle()
export class WhatsAppController {
  constructor(private readonly whatsapp: WhatsAppService) {}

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
}
