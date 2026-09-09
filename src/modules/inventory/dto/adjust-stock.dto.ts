import { IsInt, IsOptional, IsString } from 'class-validator';

export class AdjustStockDto {
  /** Positive to increase available, negative to decrease. */
  @IsInt()
  delta!: number;

  @IsOptional()
  @IsString()
  note?: string;
}
