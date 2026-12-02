/**
 * Free road routing from the FOSSGIS OSRM servers (routing.openstreetmap.de): car, bike and foot,
 * no key. Fair use only; route through our backend or self-host OSRM if traffic grows.
 */

export type TravelMode = 'car' | 'bike' | 'foot';

export interface RouteStep {
  instruction: string;
  distance: number; // metres
  duration: number; // seconds
  location: [number, number]; // [lng, lat] where the manoeuvre happens
  icon: string; // Font Awesome class
}

export interface Route {
  distance: number; // metres
  duration: number; // seconds
  coordinates: [number, number][]; // [lng, lat]
  steps: RouteStep[];
}

const BASE = 'https://routing.openstreetmap.de';

type OsrmStep = {
  distance: number;
  duration: number;
  name: string;
  ref?: string;
  maneuver: { type: string; modifier?: string; location: [number, number]; exit?: number };
};

function stepIcon(type: string, modifier = '') {
  if (type === 'arrive') return 'fa-solid fa-flag-checkered';
  if (type === 'depart') return 'fa-solid fa-location-arrow';
  if (type === 'roundabout' || type === 'rotary') return 'fa-solid fa-rotate-right';
  if (modifier.includes('uturn')) return 'fa-solid fa-arrow-rotate-left';
  if (modifier.includes('left')) return 'fa-solid fa-arrow-turn-up fa-flip-horizontal';
  if (modifier.includes('right')) return 'fa-solid fa-arrow-turn-up';
  return 'fa-solid fa-arrow-up';
}

function describe(s: OsrmStep) {
  // English only: an Urdu-only road name is left out ("Turn left" instead of "Turn left onto <Urdu>").
  const latin = (v?: string) => (v && !/[؀-ۿ]/.test(v) ? v : '');
  const road = latin(s.name) || latin(s.ref);
  const onto = road ? ` onto ${road}` : '';
  const { type, modifier = '', exit } = s.maneuver;
  const dir = modifier;
  switch (type) {
    case 'depart':
      return road ? `Head out on ${road}` : 'Start';
    case 'arrive':
      return 'You have arrived';
    case 'roundabout':
    case 'rotary':
      return `At the roundabout, take ${exit ? `exit ${exit}` : 'the exit'}${onto}`;
    case 'merge':
      return `Merge${onto}`;
    case 'on ramp':
      return `Take the ramp${onto}`;
    case 'off ramp':
      return `Take the exit${onto}`;
    case 'fork':
      return `Keep ${dir || 'straight'} at the fork${onto}`;
    case 'end of road':
      return `At the end of the road, turn ${dir}${onto}`;
    case 'continue':
    case 'new name':
      return dir && dir !== 'straight' ? `Keep ${dir}${onto}` : `Continue${onto}`;
    default:
      if (!dir || dir === 'straight') return `Continue straight${onto}`;
      if (dir === 'uturn') return `Make a U-turn${onto}`;
      return `Turn ${dir}${onto}`;
  }
}

export async function fetchRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  mode: TravelMode,
  signal?: AbortSignal,
): Promise<Route> {
  const url = `${BASE}/routed-${mode}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('The route service is busy. Try again in a moment.');
  const data = await res.json();
  const r = data?.routes?.[0];
  if (data.code !== 'Ok' || !r) throw new Error('No road route was found between these two places.');
  const steps: RouteStep[] = (r.legs?.[0]?.steps || []).map((s: OsrmStep) => ({
    instruction: describe(s),
    distance: s.distance,
    duration: s.duration,
    location: s.maneuver.location,
    icon: stepIcon(s.maneuver.type, s.maneuver.modifier),
  }));
  return { distance: r.distance, duration: r.duration, coordinates: r.geometry.coordinates, steps };
}

export function formatDistance(m: number) {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function formatDuration(s: number) {
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min`;
}

export function metresBetween(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a[1] * Math.PI) / 180) * Math.cos((b[1] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Free hand-off to the phone's maps app for voice navigation. */
export function externalNavUrl(
  to: { lat: number; lng: number },
  mode: TravelMode = 'car',
  from: { lat: number; lng: number } | null = null,
) {
  const travel = mode === 'car' ? 'driving' : mode === 'bike' ? 'bicycling' : 'walking';
  // No origin = Google starts from the phone's live position and can begin turn-by-turn right away.
  const origin = from ? `&origin=${from.lat},${from.lng}` : '&dir_action=navigate';
  return `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=${travel}${origin}`;
}
