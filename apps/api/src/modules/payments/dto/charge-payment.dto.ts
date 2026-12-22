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
    message: 'Enter the mobile money number: 7 digits, without +220.',
  })
  accountNumber!: string;
}
