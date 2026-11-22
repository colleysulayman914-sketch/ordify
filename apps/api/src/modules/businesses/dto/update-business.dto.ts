import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { BusinessCategory } from '../../../generated/prisma/client';

export class UpdateBusinessDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsEnum(BusinessCategory, { message: 'Choose a business category.' })
  category?: BusinessCategory;
}
