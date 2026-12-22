import {
  MODEM_ACCOUNT_NUMBER,
  normalizeModemAccountNumber,
} from './modem.types';

describe('mobile money numbers', () => {
  it("accepts Gambian 7-digit numbers and Modem Pay's 9-digit ones", () => {
    expect(MODEM_ACCOUNT_NUMBER.test('7654321')).toBe(true);
    expect(MODEM_ACCOUNT_NUMBER.test('700000001')).toBe(true);
    expect(MODEM_ACCOUNT_NUMBER.test('76543')).toBe(false);
    expect(MODEM_ACCOUNT_NUMBER.test('76543210')).toBe(false);
  });

  it('drops a pasted +220', () => {
    expect(normalizeModemAccountNumber('+220 765 4321')).toBe('7654321');
    expect(normalizeModemAccountNumber('765 4321')).toBe('7654321');
  });
});
