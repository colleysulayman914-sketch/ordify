'use client';

export const MOBILE_MONEY_ACCOUNT_LENGTH = 9;

/** Gambian numbers are 7 digits; Modem Pay also takes 9. */
export function isMobileMoneyNumber(value: string): boolean {
  return /^(\d{7}|\d{9})$/.test(value);
}

/** Digits only, dropping a typed or pasted +220. */
export function cleanMobileMoneyNumber(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('00220')) digits = digits.slice(5);
  else if (digits.startsWith('220') && digits.length > MOBILE_MONEY_ACCOUNT_LENGTH) {
    digits = digits.slice(3);
  }
  return digits.slice(0, MOBILE_MONEY_ACCOUNT_LENGTH);
}

export const MOBILE_MONEY_NETWORKS = [
  { value: 'wave', label: 'Wave' },
  { value: 'afrimoney', label: 'AfriMoney' },
  { value: 'qmoney', label: 'QMoney' },
  { value: 'aps', label: 'APS' },
] as const;

export function MobileMoneyFields({
  network,
  accountNumber,
  disabled,
  onNetwork,
  onAccountNumber,
}: {
  network: string;
  accountNumber: string;
  disabled: boolean;
  onNetwork: (value: string) => void;
  onAccountNumber: (value: string) => void;
}) {
  return (
    <>
      <label className="label">
        <span>Network</span>
        <select
          value={network}
          disabled={disabled}
          onChange={(event) => onNetwork(event.target.value)}
        >
          {MOBILE_MONEY_NETWORKS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="label">
        <span>Account number</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          maxLength={14}
          placeholder="7 digits"
          value={accountNumber}
          disabled={disabled}
          onChange={(event) =>
            onAccountNumber(cleanMobileMoneyNumber(event.target.value))
          }
        />
      </label>
    </>
  );
}
