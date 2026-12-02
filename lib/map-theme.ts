import type maplibregl from 'maplibre-gl';

/**
 * Duemet map theme: recolours OpenFreeMap's "Liberty" style to the Refined Calm Blue system
 * (#2563EB accent, #F6F8FB canvas, navy text) after it loads. Matched by layer id, so a style
 * update that renames a layer just leaves that layer in its original colour.
 */
export const THEME = {
  canvas: '#F6F8FB',
  residential: '#EEF2F7',
  park: '#DDEFE4',
  parkOutline: '#C5E3D0',
  water: '#C7DBF7',
  waterLine: '#A9C6F0',
  hospital: '#FBE9EE',
  school: '#EEEBFA',
  sand: '#F3EFE6',
  building: '#E4E9F0',
  buildingOutline: '#D5DCE6',
  roadMinor: '#FFFFFF',
  roadMinorCasing: '#DCE3EC',
  roadMajor: '#FFFFFF',
  roadMajorCasing: '#C9D4E3',
  motorway: '#DCE6FA',
  motorwayCasing: '#9FB8E8',
  path: '#CBD5E1',
  rail: '#B4C0D1',
  boundary: '#94A3B8',
  text: '#1E293B',
  textMuted: '#475569',
  waterText: '#2F5FB8',
  halo: '#FFFFFF',
  route: '#2563EB',
  routeCasing: '#1E40AF',
};

type Rule = { test: (id: string) => boolean; paint: Record<string, unknown> };

const has = (...parts: string[]) => (id: string) => parts.some((p) => id.includes(p));

const RULES: Rule[] = [
  { test: (id) => id === 'background', paint: { 'background-color': THEME.canvas } },
  { test: has('landuse_residential'), paint: { 'fill-color': THEME.residential, 'fill-opacity': 0.7 } },
  { test: has('park_outline'), paint: { 'line-color': THEME.parkOutline } },
  { test: (id) => id === 'park' || has('landcover_wood', 'landcover_grass', 'landcover_wetland', 'landuse_pitch', 'landuse_cemetery', 'landuse_track')(id), paint: { 'fill-color': THEME.park } },
  { test: has('landuse_hospital'), paint: { 'fill-color': THEME.hospital } },
  { test: has('landuse_school'), paint: { 'fill-color': THEME.school } },
  { test: has('landcover_sand'), paint: { 'fill-color': THEME.sand } },
  { test: (id) => id === 'water', paint: { 'fill-color': THEME.water } },
  { test: (id) => id.startsWith('waterway_') && !id.includes('label'), paint: { 'line-color': THEME.waterLine } },
  { test: (id) => id === 'building', paint: { 'fill-color': THEME.building, 'fill-outline-color': THEME.buildingOutline } },
  { test: (id) => id === 'building-3d', paint: { 'fill-extrusion-color': THEME.building, 'fill-extrusion-opacity': 0.75 } },
  { test: has('aeroway_fill'), paint: { 'fill-color': '#E8EDF4' } },
  { test: has('aeroway_runway', 'aeroway_taxiway'), paint: { 'line-color': '#D3DCE8' } },
  // roads: casings first (ids also contain the road class)
  { test: (id) => id.includes('_casing') && id.includes('motorway'), paint: { 'line-color': THEME.motorwayCasing } },
  { test: (id) => id.includes('_casing') && id.includes('trunk_primary'), paint: { 'line-color': THEME.roadMajorCasing } },
  { test: (id) => id.includes('_casing'), paint: { 'line-color': THEME.roadMinorCasing } },
  { test: (id) => /^(road|bridge|tunnel)_motorway/.test(id), paint: { 'line-color': THEME.motorway } },
  { test: (id) => /^(road|bridge|tunnel)_(trunk_primary|secondary_tertiary)/.test(id), paint: { 'line-color': THEME.roadMajor } },
  { test: (id) => /^(road|bridge|tunnel)_(minor|link|street|service_track)$/.test(id), paint: { 'line-color': THEME.roadMinor } },
  { test: has('path_pedestrian'), paint: { 'line-color': THEME.path } },
  { test: (id) => id.includes('rail') && !id.includes('hatching'), paint: { 'line-color': THEME.rail } },
  { test: has('rail_hatching'), paint: { 'line-color': THEME.rail } },
  { test: (id) => id.startsWith('boundary_'), paint: { 'line-color': THEME.boundary } },
  // labels
  { test: (id) => id.startsWith('water') && id.includes('label'), paint: { 'text-color': THEME.waterText, 'text-halo-color': THEME.halo } },
  { test: (id) => id.startsWith('highway-name') || id.startsWith('poi_'), paint: { 'text-color': THEME.textMuted, 'text-halo-color': THEME.halo, 'text-halo-width': 1.4 } },
  { test: (id) => id.startsWith('label_') || id === 'airport', paint: { 'text-color': THEME.text, 'text-halo-color': THEME.halo, 'text-halo-width': 1.6 } },
];

export function applyDuemetTheme(map: maplibregl.Map) {
  for (const layer of map.getStyle().layers || []) {
    const rule = RULES.find((r) => r.test(layer.id));
    if (!rule) continue;
    for (const [prop, value] of Object.entries(rule.paint)) {
      // Only set paint properties that belong to this layer type (e.g. no line-color on a fill).
      const kind = prop.split('-')[0] === 'fill' && prop.startsWith('fill-extrusion') ? 'fill-extrusion' : prop.split('-')[0];
      if (!layer.type.startsWith(kind) && !(kind === 'text' && layer.type === 'symbol')) continue;
      try {
        map.setPaintProperty(layer.id, prop, value);
      } catch {
        /* a property this layer doesn't support: keep its default */
      }
    }
  }
}
