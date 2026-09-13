import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PaymentsService } from './payments.service';
import type { WaveWebhookPayload } from './wave.types';

type RawBodyRequest = Request & { rawBody?: Buffer };

@Controller('payments/wave')
@SkipThrottle()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('webhook')
  @HttpCode(200)
  async receive(
    @Req() req: RawBodyRequest,
    @Headers('wave-signature') signature: string | undefined,
    @Body() payload: WaveWebhookPayload,
  ) {
    const rawBody = req.rawBody;
    if (rawBody === undefined) {
      throw new BadRequestException('Missing raw request body.');
    }
    this.payments.assertWebhookSignature(rawBody, signature);
    await this.payments.handleWebhookPayload(payload);
    return { status: 'ok' };
  }
}
