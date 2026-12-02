/**
 * Free place search that merges two OpenStreetMap engines:
 *  - Photon (photon.komoot.io): fast, typo-tolerant, good at shops/plazas/partial words, ranks near a point.
 *  - Nominatim (through our backend proxy, cached + throttled): best at areas and formal addresses.
 * Also understands pasted coordinates and Google Maps links, the reliable way to hit an exact door.
 */
import { apiFetch } from '@/lib/api';

export interface GeoResult {
  lat: number;
  lon: number;
  /** Bold first line, e.g. "Dolmen Mall" or "House 12, Street 4". */
  title: string;
  /** Grey second line, e.g. "Clifton, Karachi". */
  detail: string;
  /** Short label for chips and input boxes. */
  label: string;
  kind?: 'coords';
  /** In Pakistan (ranking only). */
  pk?: boolean;
}

const PHOTON = 'https://photon.komoot.io';

type PhotonProps = {
  name?: string;
  housenumber?: string;
  street?: string;
  district?: string;
  locality?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
  osm_value?: string;
  countrycode?: string;
};
type PhotonFeature = { geometry: { coordinates: [number, number] }; properties: PhotonProps };
type NominatimRow = { lat: string; lon: string; display_name: string };

const uniq = (parts: (string | undefined)[]) => {
  const out: string[] = [];
  for (const p of parts) if (p && !out.includes(p)) out.push(p);
  return out;
};

function fromPhoton(f: PhotonFeature): GeoResult {
  const p = f.properties;
  const [lon, lat] = f.geometry.coordinates;
  const streetLine = uniq([p.housenumber, p.street]).join(' ');
  const title = p.name || streetLine || p.district || p.city || 'Dropped pin';
  const detail = uniq([p.name ? streetLine : undefined, p.district, p.locality, p.city, p.state])
    .filter((x) => x && x !== title)
    .join(', ');
  const label = uniq([title, p.district || p.locality || p.city]).slice(0, 2).join(', ');
  return { lat, lon, title, detail, label };
}

function fromNominatim(r: NominatimRow): GeoResult {
  const parts = r.display_name.split(',').map((x) => x.trim()).filter(Boolean);
  return {
    lat: Number(r.lat),
    lon: Number(r.lon),
    title: parts[0] || r.display_name,
    detail: parts.slice(1).filter((x) => x !== 'Pakistan').join(', '),
    label: parts.slice(0, 2).join(', '),
  };
}

/** "24.86, 67.00", "24.86 67.00", or a Google Maps link (…@24.86,67.00… / ?q=24.86,67.00 / !3d24.86!4d67.00). */
export function parseCoordinates(text: string): { lat: number; lon: number } | null {
  const t = text.trim();
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination|daddr)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i,
    /^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (!m) continue;
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
  }
  return null;
}

function isNear(a: GeoResult, b: GeoResult) {
  return Math.abs(a.lat - b.lat) < 0.0015 && Math.abs(a.lon - b.lon) < 0.0015;
}

/** Search both engines, nearest-first when `near` is given, duplicates removed. */
export async function searchPlaces(
  q: string,
  near?: { lat: number; lng: number } | null,
  signal?: AbortSignal,
): Promise<GeoResult[]> {
  const bias = near ? `&lat=${near.lat}&lon=${near.lng}&location_bias_scale=0.4&zoom=12` : '';
  const photon = fetch(`${PHOTON}/api/?q=${encodeURIComponent(q)}&limit=7&lang=en${bias}`, { signal })
    .then((r) => (r.ok ? r.json() : { features: [] }))
    .then((d: { features?: PhotonFeature[] }) =>
      (d.features || []).map((f) => ({ ...fromPhoton(f), pk: (f.properties.countrycode || '').toUpperCase() === 'PK' })),
    )
    .catch(() => [] as GeoResult[]);
  const nominatim = apiFetch<NominatimRow[]>(`/api/public/geocode?limit=5&q=${encodeURIComponent(q)}`, { skipAuth: true })
    .then((rows) => (rows || []).map(fromNominatim))
    .catch(() => [] as GeoResult[]);
  const [a0, b] = await Promise.all([photon, nominatim]);
  // Duemet serves Pakistan: put Pakistani matches first (same-name towns exist across the region).
  const a = [...a0.filter((r) => r.pk), ...a0.filter((r) => !r.pk)];
  const out: GeoResult[] = [];
  for (const r of [...a, ...b]) {
    if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon)) continue;
    if (out.some((o) => o.title.toLowerCase() === r.title.toLowerCase() && isNear(o, r))) continue;
    out.push(r);
  }
  return out.slice(0, 8);
}

/** Nearest address for a dropped pin. Falls back to the raw coordinates. */
export async function reverseGeocode(lat: number, lon: number): Promise<GeoResult> {
  const coordsLabel = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  try {
    const r = await fetch(`${PHOTON}/reverse?lat=${lat}&lon=${lon}&lang=en&limit=1`);
    const d = (await r.json()) as { features?: PhotonFeature[] };
    const f = d.features?.[0];
    if (f) {
      const g = fromPhoton(f);
      // A pin is rarely exactly on the nearest named place: say "Near …" instead of claiming it.
      const title = f.properties.name ? `Near ${f.properties.name}` : g.title;
      const area = f.properties.district || f.properties.locality || f.properties.city;
      return {
        lat,
        lon,
        title,
        detail: g.detail ? `${g.detail} · ${coordsLabel}` : coordsLabel,
        label: area && area !== title ? `${title}, ${area}` : title,
      };
    }
  } catch {
    /* fall through */
  }
  return { lat, lon, title: 'Dropped pin', detail: coordsLabel, label: coordsLabel, kind: 'coords' };
}
