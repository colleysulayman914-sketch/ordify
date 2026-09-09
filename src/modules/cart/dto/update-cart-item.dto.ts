import { IsInt, IsUUID, Min } from 'class-validator';

export class UpdateCartItemDto {
  @IsUUID()
  customerId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}
