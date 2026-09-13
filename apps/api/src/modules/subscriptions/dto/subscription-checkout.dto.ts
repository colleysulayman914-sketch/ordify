import { IsEnum, IsOptional } from 'class-validator';
import { BillingInterval } from '../../../generated/prisma/client';

export class SubscriptionCheckoutDto {
  @IsOptional()
  @IsEnum(BillingInterval)
  interval?: BillingInterval;
}
