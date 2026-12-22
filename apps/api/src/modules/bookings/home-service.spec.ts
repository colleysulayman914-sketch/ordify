import { checkSlot, occupiedRange } from './booking-slots';
import {
  findHomeArea,
  locationFromMessage,
  mapsLink,
  parseHomeAreas,
  parseMapLink,
} from './home-service';

describe('home service areas', () => {
  it('keeps only valid areas', () => {
    expect(
      parseHomeAreas([
        { area: ' Serrekunda ', feeCents: 10000 },
        { area: '', feeCents: 5000 },
        { area: 'Brikama', feeCents: -1 },
        { area: 'Bakau', feeCents: 1.5 },
        'junk',
      ]),
    ).toEqual([{ area: 'Serrekunda', feeCents: 10000 }]);
    expect(parseHomeAreas(null)).toEqual([]);
  });

  it('matches an area loosely by name', () => {
    const areas = [
      { area: 'Kololi', feeCents: 15000 },
      { area: 'Bijilo / Brufut', feeCents: 20000 },
    ];
    expect(findHomeArea(areas, ' kololi ')?.feeCents).toBe(15000);
    expect(findHomeArea(areas, 'bijilo brufut')?.feeCents).toBe(20000);
    expect(findHomeArea(areas, 'Banjul')).toBeUndefined();
    expect(findHomeArea(areas, '')).toBeUndefined();
  });
});

describe('shared locations', () => {
  it('reads coordinates from long Google Maps links', () => {
    expect(
      parseMapLink(
        'here https://www.google.com/maps?q=13.4549,-16.6789 thanks',
      ),
    ).toEqual({ latitude: 13.4549, longitude: -16.6789 });
    expect(parseMapLink('https://maps.google.com/?q=13.45%2C-16.67')).toEqual({
      latitude: 13.45,
      longitude: -16.67,
    });
    expect(
      parseMapLink('https://www.google.com/maps/@13.4401,-16.7012,17z'),
    ).toEqual({ latitude: 13.4401, longitude: -16.7012 });
    expect(
      parseMapLink(
        'https://www.google.com/maps/place/Senegambia/@13.43,-16.70,15z/data=!3m1!4b1!4m6!3m5!3d13.4389!4d-16.7051',
      ),
    ).toEqual({ latitude: 13.4389, longitude: -16.7051 });
  });

  it('keeps short links it cannot read', () => {
    expect(parseMapLink('my house https://maps.app.goo.gl/AbC123xyz.')).toEqual(
      {
        mapUrl: 'https://maps.app.goo.gl/AbC123xyz',
      },
    );
  });

  it('ignores messages without a map link', () => {
    expect(parseMapLink('I live near the mosque in Kololi')).toBeNull();
    expect(parseMapLink('https://example.com/maps?q=1,2')).toBeNull();
  });

  it('reads a WhatsApp location pin from the stored message', () => {
    expect(
      locationFromMessage({
        body: '📍 Shared location: Kololi',
        rawPayload: {
          type: 'location',
          location: {
            latitude: 13.44,
            longitude: -16.72,
            name: 'Home',
            address: 'Kololi',
          },
        },
      }),
    ).toEqual({ latitude: 13.44, longitude: -16.72, label: 'Home, Kololi' });
  });

  it('falls back to a map link in a text message', () => {
    expect(
      locationFromMessage({
        body: 'https://maps.google.com/?q=13.4,-16.6',
        rawPayload: { type: 'text', text: { body: 'x' } },
      }),
    ).toEqual({ latitude: 13.4, longitude: -16.6 });
    expect(locationFromMessage({ body: 'hello', rawPayload: null })).toBeNull();
  });

  it('builds a link the shop can open', () => {
    expect(
      mapsLink({ homeLatitude: 13.4, homeLongitude: -16.6, homeMapUrl: null }),
    ).toBe('https://www.google.com/maps/search/?api=1&query=13.4,-16.6');
    expect(
      mapsLink({
        homeLatitude: null,
        homeLongitude: null,
        homeMapUrl: 'https://maps.app.goo.gl/x',
      }),
    ).toBe('https://maps.app.goo.gl/x');
  });
});

describe('home visit travel time', () => {
  const now = new Date('2026-11-24T08:00:00Z');
  const hours = { opensAt: 9 * 60, closesAt: 18 * 60 };
  const at = (hhmm: string) => new Date(`2026-11-25T${hhmm}:00Z`);

  it('blocks travel time around an existing home visit', () => {
    const existing = [
      occupiedRange({
        startsAt: at('12:00'),
        endsAt: at('12:30'),
        travelMinutes: 30,
      }),
    ];
    const slot = (hhmm: string) =>
      checkSlot({
        startsAt: at(hhmm),
        durationMinutes: 30,
        hours,
        capacity: 1,
        existing,
        now,
      });
    expect(slot('11:00')).toBeNull();
    expect(slot('11:30')).toBe('full');
    expect(slot('12:30')).toBe('full');
    expect(slot('13:00')).toBeNull();
  });

  it('needs room for travel before and after a new home visit', () => {
    const existing = [{ startsAt: at('10:00'), endsAt: at('10:30') }];
    const slot = (hhmm: string) =>
      checkSlot({
        startsAt: at(hhmm),
        durationMinutes: 30,
        bufferMinutes: 30,
        hours,
        capacity: 1,
        existing,
        now,
      });
    expect(slot('10:30')).toBe('full');
    expect(slot('11:00')).toBeNull();
    expect(slot('09:30')).toBe('full');
    // Travel 08:30-09:00 and back 09:30-10:00 ends as the 10:00 booking starts.
    expect(slot('09:00')).toBeNull();
  });
});
