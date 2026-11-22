import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SetWhatsAppNumberDto {
  @IsString()
  @MaxLength(6)
  countryCode!: string;

  @IsString()
  @MaxLength(32)
  phoneNumber!: string;

  /** Name customers see in WhatsApp. Defaults to the business name. */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  displayName?: string;
}

export class RequestWhatsAppCodeDto {
  @IsIn(['SMS', 'VOICE'])
  method!: 'SMS' | 'VOICE';
}

export class VerifyWhatsAppCodeDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}
