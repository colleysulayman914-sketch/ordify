import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  AcceptedPayment,
  BusinessCategory,
  ShopLanguage,
} from '../../../generated/prisma/client';

export const MAX_FAQS = 10;

export class BusinessFaqDto {
  @IsString()
  @MinLength(1, { message: 'Each FAQ needs a question.' })
  @MaxLength(200)
  question!: string;

  @IsString()
  @MinLength(1, { message: 'Each FAQ needs an answer.' })
  @MaxLength(500)
  answer!: string;
}

/**
 * Shop details and profile. Every field is optional; for the free-text
 * profile fields an empty string clears the value.
 */
export class UpdateBusinessDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsEnum(BusinessCategory, { message: 'Choose a business category.' })
  category?: BusinessCategory;

  @IsOptional()
  @IsBoolean()
  sellsProducts?: boolean;

  @IsOptional()
  @IsBoolean()
  offersServices?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  landmark?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deliveryInfo?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(AcceptedPayment, { each: true })
  acceptedPayments?: AcceptedPayment[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  policies?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(ShopLanguage, { each: true })
  languages?: ShopLanguage[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_FAQS, { message: `Add at most ${MAX_FAQS} FAQs.` })
  @ValidateNested({ each: true })
  @Type(() => BusinessFaqDto)
  faqs?: BusinessFaqDto[];
}
