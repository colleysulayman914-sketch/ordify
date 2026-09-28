import { IsEnum, IsIn, IsOptional, Matches } from 'class-validator';
import { BillingInterval } from '../../../generated/prisma/client';
import { MODEM_NETWORKS, type ModemNetwork } from '../../payments/modem.types';

export class SubscriptionCheckoutDto {
  @IsOptional()
  @IsEnum(BillingInterval)
  interval?: BillingInterval;

  @IsIn(MODEM_NETWORKS)
  network!: ModemNetwork;

  @Matches(/^\d{7}$/)
  accountNumber!: string;
}
