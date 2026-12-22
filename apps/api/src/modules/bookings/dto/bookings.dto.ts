import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateServiceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsInt()
  @Min(0)
  priceCents!: number;

  @IsInt()
  @Min(5)
  @Max(12 * 60)
  durationMinutes!: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  availableAtHome?: boolean;
}

export class UpdateServiceDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceCents?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(12 * 60)
  durationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  availableAtHome?: boolean;
}

export const MAX_HOME_AREAS = 30;

export class HomeServiceAreaDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  area!: string;

  /** Home visit fee for this area, in bututs. */
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  feeCents!: number;
}

const CLOCK = /^\d{1,2}:\d{2}$/;

export class OpeningDayDto {
  @IsInt()
  @Min(0)
  @Max(6)
  weekday!: number;

  @IsBoolean()
  open!: boolean;

  @IsOptional()
  @Matches(CLOCK, { message: 'opensAt must look like 09:00' })
  opensAt?: string;

  @IsOptional()
  @Matches(CLOCK, { message: 'closesAt must look like 18:00' })
  closesAt?: string;
}

export class UpdateBookingSettingsDto {
  /** Customers the shop can serve at the same time. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  capacity?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => OpeningDayDto)
  hours?: OpeningDayDto[];

  /** Bookings are only confirmed once paid in full. */
  @IsOptional()
  @IsBoolean()
  requiresPayment?: boolean;

  @IsOptional()
  @IsBoolean()
  homeServiceEnabled?: boolean;

  /** Blocked before and after each home visit for travelling. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  homeServiceTravelMinutes?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_HOME_AREAS)
  @ValidateNested({ each: true })
  @Type(() => HomeServiceAreaDto)
  homeServiceAreas?: HomeServiceAreaDto[];
}
