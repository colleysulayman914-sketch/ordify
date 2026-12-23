import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { BusinessCategory } from '../../../generated/prisma/client';

export class CreateBusinessDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEnum(BusinessCategory, { message: 'Choose a business category.' })
  category!: BusinessCategory;

  /** Left out: decided by the category. A shop can do both. */
  @IsOptional()
  @IsBoolean()
  sellsProducts?: boolean;

  @IsOptional()
  @IsBoolean()
  offersServices?: boolean;

  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must be lowercase letters, numbers, and hyphens',
  })
  slug!: string;

  /** Country code of the shop's WhatsApp number, e.g. "220" or "+220". */
  @IsString()
  @MaxLength(6)
  whatsappCountryCode!: string;

  /** The shop's WhatsApp number without the country code. */
  @IsString()
  @MaxLength(32)
  whatsappPhoneNumber!: string;
}
