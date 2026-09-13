import { IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class UpsertCustomerDto {
  @IsString()
  @Matches(/^\+?[0-9]{8,15}$/, {
    message: 'phone must be 8–15 digits, optional leading +',
  })
  phone!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  whatsappId?: string;
}
