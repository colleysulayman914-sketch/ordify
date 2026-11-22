import { BadRequestException } from '@nestjs/common';
import { formatWhatsAppPhone, parseWhatsAppPhone } from './whatsapp-phone';

describe('parseWhatsAppPhone', () => {
  it('normalises a Gambian number', () => {
    expect(parseWhatsAppPhone('+220', '765 4321')).toEqual({
      countryCode: '220',
      nationalNumber: '7654321',
      fullNumber: '2207654321',
    });
  });

  it('drops a repeated country code and a leading trunk zero', () => {
    expect(parseWhatsAppPhone('220', '+220 765-4321').fullNumber).toBe(
      '2207654321',
    );
    expect(parseWhatsAppPhone('44', '07700 900123').fullNumber).toBe(
      '447700900123',
    );
  });

  it.each([
    ['', '7654321'],
    ['0', '7654321'],
    ['2200', '7654321'],
    ['220', '123'],
    ['220', '1234567890123'],
  ])('rejects country code %p with number %p', (cc, number) => {
    expect(() => parseWhatsAppPhone(cc, number)).toThrow(BadRequestException);
  });
});

describe('formatWhatsAppPhone', () => {
  it('groups 7-digit local numbers', () => {
    expect(formatWhatsAppPhone('220', '2207654321')).toBe('+220 765 4321');
  });

  it('falls back to +digits', () => {
    expect(formatWhatsAppPhone(null, '447700900123')).toBe('+447700900123');
    expect(formatWhatsAppPhone('44', '447700900123')).toBe('+44 7700900123');
    expect(formatWhatsAppPhone('220', null)).toBeNull();
  });
});
