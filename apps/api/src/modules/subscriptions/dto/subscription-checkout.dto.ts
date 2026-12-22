import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, Matches } from 'class-validator';
import { BillingInterval } from '../../../generated/prisma/client';
import {
  MODEM_ACCOUNT_NUMBER,
  MODEM_NETWORKS,
  normalizeModemAccountNumber,
  type ModemNetwork,
} from '../../payments/modem.types';

export class SubscriptionCheckoutDto {
  @IsOptional()
  @IsEnum(BillingInterval)
  interval?: BillingInterval;

  @IsIn(MODEM_NETWORKS)
  network!: ModemNetwork;

  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeModemAccountNumber(value) : value,
  )
  @Matches(MODEM_ACCOUNT_NUMBER, {
    message: 'Enter the mobile money number: 7 digits, without +220.',
  })
  accountNumber!: string;
}
