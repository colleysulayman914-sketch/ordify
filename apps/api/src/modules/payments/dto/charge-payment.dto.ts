import { IsIn, Matches } from 'class-validator';
import { MODEM_NETWORKS, type ModemNetwork } from '../modem.types';

export class ChargePaymentDto {
  @IsIn(MODEM_NETWORKS)
  network!: ModemNetwork;

  @Matches(/^\d{7}$/)
  accountNumber!: string;
}
