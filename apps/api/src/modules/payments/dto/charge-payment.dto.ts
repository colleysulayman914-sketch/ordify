import { Transform } from 'class-transformer';
import { IsIn, Matches } from 'class-validator';
import {
  MODEM_ACCOUNT_NUMBER,
  MODEM_NETWORKS,
  normalizeModemAccountNumber,
  type ModemNetwork,
} from '../modem.types';

export class ChargePaymentDto {
  @IsIn(MODEM_NETWORKS)
  network!: ModemNetwork;

  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeModemAccountNumber(value) : value,
  )
  @Matches(MODEM_ACCOUNT_NUMBER, {
    message: 'Enter the 9-digit mobile money account number.',
  })
  accountNumber!: string;
}
