import type { Prisma } from '../../generated/prisma/client';

/** One area a shop travels to, with its home visit fee. */
export interface HomeServiceArea {
  area: string;
  feeCents: number;
}

export interface SharedLocation {
  latitude?: number;
  longitude?: number;
  /** Place name and/or address WhatsApp sent with a location pin. */
  label?: string;
  /** A map link we could not read coordinates from (e.g. a short link). */
  mapUrl?: string;
}

/** Areas are stored as JSON; ignore anything malformed. */
export function parseHomeAreas(
  value: Prisma.JsonValue | undefined,
): HomeServiceArea[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return [];
    }
    const { area, feeCents } = item as Record<string, unknown>;
    return typeof area === 'string' &&
      area.trim().length > 0 &&
      typeof feeCents === 'number' &&
      Number.isInteger(feeCents) &&
      feeCents >= 0
      ? [{ area: area.trim(), feeCents }]
      : [];
  });
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The configured area matching what the customer or AI said, if any. */
export function findHomeArea(
  areas: HomeServiceArea[],
  name: string,
): HomeServiceArea | undefined {
  const wanted = normalize(name);
  if (wanted.length === 0) return undefined;
  return areas.find((a) => normalize(a.area) === wanted);
}

function validCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

const MAP_URL =
  /\bhttps?:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps\S*|maps\.google\.[a-z.]+\S*|maps\.app\.goo\.gl\/\S+|goo\.gl\/maps\/\S+|maps\.apple\.com\/\S+)/i;

const NUMBER = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const COORDINATE_PATTERNS = [
  // .../place/...!3d13.4549!4d-16.6789 (the pin itself; prefer over the view)
  new RegExp(String.raw`!3d${NUMBER}!4d${NUMBER}`),
  // ?q=13.45,-16.67  &query=  &ll=  &daddr=  (comma may be encoded)
  new RegExp(
    String.raw`[?&](?:q|query|ll|daddr|destination)=(?:loc:)?${NUMBER}(?:,|%2C)\+?(?:%20)?${NUMBER}`,
    'i',
  ),
  // /maps/@13.45,-16.67,17z  or /search/13.45,+-16.67
  new RegExp(String.raw`[@/]${NUMBER},\+?${NUMBER}`),
];

/**
 * Reads a Google (or Apple) Maps link out of a message. Long links give
 * coordinates; short links (maps.app.goo.gl) only redirect, so we keep the
 * link for the shop to open.
 */
export function parseMapLink(text: string): SharedLocation | null {
  const match = MAP_URL.exec(text);
  if (match === null) return null;
  const url = match[0].replace(/[),.;!?]+$/, '');
  for (const pattern of COORDINATE_PATTERNS) {
    const coords = pattern.exec(url);
    if (coords === null) continue;
    const latitude = Number(coords[1]);
    const longitude = Number(coords[2]);
    if (validCoordinates(latitude, longitude)) {
      return { latitude, longitude };
    }
  }
  return { mapUrl: url.slice(0, 500) };
}

/** A location pin or a map link from one stored inbound WhatsApp message. */
export function locationFromMessage(message: {
  body: string | null;
  rawPayload: Prisma.JsonValue | null;
}): SharedLocation | null {
  const raw = message.rawPayload;
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const location = (raw as Record<string, unknown>).location;
    if (location !== null && typeof location === 'object') {
      const loc = location as Record<string, unknown>;
      const latitude = Number(loc.latitude);
      const longitude = Number(loc.longitude);
      if (validCoordinates(latitude, longitude)) {
        const label = [loc.name, loc.address]
          .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
          .join(', ');
        return { latitude, longitude, ...(label !== '' ? { label } : {}) };
      }
    }
  }
  return message.body !== null ? parseMapLink(message.body) : null;
}

/** Link the shop can tap to see the customer's location. */
export function mapsLink(location: {
  homeLatitude: number | null;
  homeLongitude: number | null;
  homeMapUrl: string | null;
}): string | null {
  if (location.homeLatitude !== null && location.homeLongitude !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${location.homeLatitude},${location.homeLongitude}`;
  }
  return location.homeMapUrl;
}
