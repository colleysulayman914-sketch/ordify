import { IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CheckoutDto {
  @IsUUID()
  customerId!: string;

  @IsString()
  @MinLength(8)
  idempotencyKey!: string;

  @IsOptional()
  @IsString()
  deliveryAddress?: string;
}
