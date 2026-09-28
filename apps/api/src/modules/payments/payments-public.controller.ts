import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ChargePaymentDto } from './dto/charge-payment.dto';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsPublicController {
  constructor(private readonly payments: PaymentsService) {}

  @Get(':paymentId/checkout')
  checkout(@Param('paymentId', ParseUUIDPipe) paymentId: string) {
    return this.payments.getPublicCheckout(paymentId);
  }

  @Post(':paymentId/charge')
  @HttpCode(200)
  charge(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: ChargePaymentDto,
  ) {
    return this.payments.chargePayment(
      paymentId,
      dto.network,
      dto.accountNumber,
    );
  }
}
