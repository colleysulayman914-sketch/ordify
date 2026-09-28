'use client';

export const MOBILE_MONEY_ACCOUNT_LENGTH = 9;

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
          maxLength={MOBILE_MONEY_ACCOUNT_LENGTH}
          pattern="\d{9}"
          placeholder="9 digits"
          value={accountNumber}
          disabled={disabled}
          onChange={(event) =>
            onAccountNumber(
              event.target.value
                .replace(/\D/g, '')
                .slice(0, MOBILE_MONEY_ACCOUNT_LENGTH),
            )
          }
        />
      </label>
    </>
  );
}
