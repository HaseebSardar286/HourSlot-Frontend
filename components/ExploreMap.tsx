'use client';

import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { fetchOsmPlaces, osmTagsFor, type OsmPlace } from '@/lib/osm-places';
import { frameMap, framePoints } from '@/lib/map-view';
import { applyDuemetTheme, THEME } from '@/lib/map-theme';
import styles from './ExploreMap.module.css';

/**
 * Explore map on MapLibre (open source) with OpenFreeMap's free "Liberty" style: vector map with
 * smooth zoom, sharp labels and 3D buildings, no key or account. Blue pills are Duemet providers;
 * grey dots are other businesses from OpenStreetMap (no booking).
 */

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const KARACHI: [number, number] = [67.0011, 24.8607];
const OTHER_PLACES_MIN_ZOOM = 14;

/**
 * Extra base maps, drawn as raster layers under our pins and route:
 *  - satellite: Esri World Imagery photos, with Esri road + place labels on top
 */
type BaseLayer = 'default' | 'satellite';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const BASE_LAYERS: { id: BaseLayer; label: string; icon: string }[] = [
  { id: 'default', label: 'Default', icon: 'fa-map' },
  { id: 'satellite', label: 'Satellite', icon: 'fa-earth-asia' },
];
const RASTER_LAYERS: Record<Exclude<BaseLayer, 'default'>, string[]> = {
  satellite: ['esri-imagery', 'esri-roads', 'esri-places'],
};

export interface ExploreMarker {
  id: number;
  lat: number;
  lng: number;
  /** Font Awesome class for the category. */
  icon?: string;
  /** Short text in the pill, e.g. a rating "4.8". */
  badge?: string;
}

interface Props {
  markers: ExploreMarker[];
  userLocation?: { lat: number; lng: number; accuracy?: number; heading?: number | null } | null;
  /** Shown instead of "You are here" when the point is a searched place. */
  userLocationLabel?: string;
  selectedId?: number | null;
  onMarkerClick?: (id: number) => void;
  onLocate?: () => void;
  locating?: boolean;
  /** Fit the view to all pins when they change. */
  fitMarkers?: boolean;
  /** Fly here at street level whenever `key` changes. */
  focusPoint?: { lat: number; lng: number; key: number } | null;
  /** Category or search text: picks which other places to show. Undefined hides that layer. */
  otherPlacesQuery?: string;
  /** Road route to draw, as [lng, lat] points. */
  route?: [number, number][] | null;
  /** Keep the camera on the customer (live navigation). */
  followUser?: boolean;
  /** "Choose on map": the next tap anywhere picks that spot. */
  pickMode?: boolean;
  /** Tap in pick mode, or right-click / long-press any time (drop a pin). */
  onMapPick?: (lat: number, lng: number) => void;
  /** Extra pins: a dropped/searched place, route start and end. */
  pins?: { lat: number; lng: number; kind: 'place' | 'start' | 'end' }[];
  /** Map centre changes (lets search rank results near what the customer is looking at). */
  onCenterChange?: (lat: number, lng: number) => void;
  className?: string;
}

function escapeHtml(v: string) {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function otherPlaceHtml(p: OsmPlace) {
  const lines: string[] = [];
  if (p.kind) lines.push(`<p class="${styles.popLine}">${escapeHtml(p.kind)}</p>`);
  if (p.address) lines.push(`<p class="${styles.popLine}">${escapeHtml(p.address)}</p>`);
  if (p.phone) lines.push(`<p class="${styles.popLine}"><i class="fa-solid fa-phone"></i> ${escapeHtml(p.phone)}</p>`);
  if (p.hours) lines.push(`<p class="${styles.popLine}"><i class="fa-regular fa-clock"></i> ${escapeHtml(p.hours)}</p>`);
  const links = [
    `<a href="https://www.openstreetmap.org/directions?to=${p.lat}%2C${p.lng}" target="_blank" rel="noopener noreferrer">Directions</a>`,
  ];
  if (p.website && /^https?:\/\//i.test(p.website)) {
    links.push(`<a href="${escapeHtml(p.website)}" target="_blank" rel="noopener noreferrer nofollow">Website</a>`);
  }
  return `<div class="${styles.pop}">
    <p class="${styles.popTitle}">${escapeHtml(p.name)}</p>
    ${lines.join('')}
    <p class="${styles.popNote}">Not on Duemet yet, so it can't be booked here.</p>
    <p class="${styles.popLinks}">${links.join(' · ')}</p>
  </div>`;
}

function metres(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a[1] * Math.PI) / 180) * Math.cos((b[1] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export default function ExploreMap({
  markers,
  userLocation = null,
  userLocationLabel,
  selectedId = null,
  onMarkerClick,
  onLocate,
  locating = false,
  fitMarkers = true,
  focusPoint = null,
  otherPlacesQuery,
  route = null,
  followUser = false,
  pickMode = false,
  onMapPick,
  pins = [],
  onCenterChange,
  className = '',
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinRefs = useRef<maplibregl.Marker[]>([]);
  const youRef = useRef<maplibregl.Marker | null>(null);
  const clickRef = useRef(onMarkerClick);
  const markersRef = useRef(markers);
  const pickRef = useRef({ pickMode, onMapPick, onCenterChange });
  const extraPins = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    pickRef.current = { pickMode, onMapPick, onCenterChange };
  });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tilted, setTilted] = useState(false);
  // Live navigation: the customer dragged the map, so stop following until they tap "Re-centre".
  const [followPaused, setFollowPaused] = useState(false);
  const othersEnabled = otherPlacesQuery !== undefined;

  useEffect(() => {
    clickRef.current = onMarkerClick;
  }, [onMarkerClick]);
  useEffect(() => {
    markersRef.current = markers;
  }, [markers]);

  // ---- create the map once
  useEffect(() => {
    if (!box.current || mapRef.current) return;
    const first = markersRef.current[0];
    const map = new maplibregl.Map({
      container: box.current,
      style: STYLE_URL,
      center: first ? [first.lng, first.lat] : KARACHI,
      zoom: 12,
      attributionControl: { compact: true },
      dragRotate: true,
      pitchWithRotate: true,
    });
    map.on('load', () => {
      // English only: the English name, else name:latin (an English-letter spelling of every name, e.g.
      // "Bilam Colony" for an Urdu-only street). name_en is NOT used: it falls back to the Urdu name.
      for (const layer of map.getStyle().layers || []) {
        if (layer.type !== 'symbol') continue;
        const field = map.getLayoutProperty(layer.id, 'text-field');
        if (!field || !JSON.stringify(field).includes('name')) continue;
        map.setLayoutProperty(layer.id, 'text-field', [
          'coalesce',
          ['get', 'name:en'],
          ['get', 'name:latin'],
          ['get', 'name_int'],
          ['get', 'name'],
        ]);
      }
      applyDuemetTheme(map);
      // Raster base maps sit under the route/pins and stay hidden until picked in "Layers".
      const raster = (id: string, tiles: string, attribution: string, maxzoom = 19) => {
        map.addSource(id, { type: 'raster', tiles: [tiles], tileSize: 256, maxzoom, attribution });
        map.addLayer({ id, type: 'raster', source: id, layout: { visibility: 'none' } });
      };
      raster('esri-imagery', `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, 'Imagery © Esri, Maxar, Earthstar Geographics');
      raster('esri-roads', `${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, 'Esri');
      raster('esri-places', `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, 'Esri');
      map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'route-casing',
        type: 'line',
        source: 'route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': THEME.routeCasing, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 6, 18, 14] },
      });
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': THEME.route, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3.5, 18, 9] },
      });
      map.addSource('others', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'others',
        type: 'circle',
        source: 'others',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 5, 18, 8],
          'circle-color': '#64748b',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.92,
        },
      });
      map.on('click', 'others', (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = JSON.parse(String(f.properties?.json || '{}')) as OsmPlace;
        new maplibregl.Popup({ offset: 10, maxWidth: '260px', className: styles.popWrap })
          .setLngLat([p.lng, p.lat])
          .setHTML(otherPlaceHtml(p))
          .addTo(map);
      });
      map.on('mouseenter', 'others', () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', 'others', () => (map.getCanvas().style.cursor = ''));
      // Tap to pick (pick mode); right-click or long-press drops a pin any time, like Google Maps.
      map.on('click', (e) => {
        const { pickMode: on, onMapPick: cb } = pickRef.current;
        if (on && cb) cb(e.lngLat.lat, e.lngLat.lng);
      });
      map.on('contextmenu', (e) => pickRef.current.onMapPick?.(e.lngLat.lat, e.lngLat.lng));
      let press: ReturnType<typeof setTimeout> | null = null;
      const cancelPress = () => {
        if (press) clearTimeout(press);
        press = null;
      };
      map.on('touchstart', (e) => {
        cancelPress();
        if (e.originalEvent.touches.length !== 1) return;
        const at = e.lngLat;
        press = setTimeout(() => pickRef.current.onMapPick?.(at.lat, at.lng), 600);
      });
      map.on('touchmove', cancelPress);
      map.on('touchend', cancelPress);
      map.on('moveend', () => {
        const c = map.getCenter();
        pickRef.current.onCenterChange?.(c.lat, c.lng);
      });
      setReady(true);
    });
    map.on('error', (e) => {
      // A missing tile or font is harmless; only a failed style load leaves the map blank.
      if (!map.isStyleLoaded() && String((e as { error?: Error }).error?.message || '').includes('style')) setFailed(true);
    });
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  // ---- Duemet pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pinRefs.current.forEach((m) => m.remove());
    pinRefs.current = markers.map((m) => {
      const selected = m.id === selectedId;
      // MapLibre positions the outer element with its own transform; the pill's look and hover
      // effects live on the inner button so they never move the pin off its coordinates.
      const el = document.createElement('div');
      el.className = styles.pinHost;
      if (selected) el.style.zIndex = '3';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${styles.pill} ${selected ? styles.pillOn : ''}`;
      const icon = (m.icon || 'fa-solid fa-store').replace(/[^a-z0-9 -]/gi, '');
      btn.innerHTML = `<i class="${icon}" aria-hidden="true"></i>${m.badge ? `<span>${escapeHtml(m.badge)}</span>` : ''}`;
      btn.setAttribute('aria-label', 'Duemet provider');
      el.appendChild(btn);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        clickRef.current?.(m.id);
      });
      return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([m.lng, m.lat]).addTo(map);
    });
  }, [markers, selectedId]);

  // ---- road route: draw it and frame it once
  const routeKey = route && route.length > 1 ? `${route.length}:${route[0].join()}:${route[route.length - 1].join()}` : '';
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const src = map.getSource('route') as maplibregl.GeoJSONSource | undefined;
    if (!route || route.length < 2) {
      src?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    src?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route } });
    if (followUser) return;
    const b = new maplibregl.LngLatBounds(route[0], route[0]);
    route.forEach((p) => b.extend(p));
    // Wide screens: the directions card sits top-left, so keep the route clear of it.
    const wide = map.getContainer().clientWidth > 700 && window.innerWidth > 960;
    map.fitBounds(b, {
      padding: wide ? { top: 60, bottom: 60, left: 430, right: 70 } : { top: 70, bottom: 40, left: 40, right: 60 },
      duration: 800,
      maxZoom: 16,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- redraw only when the route itself changes
  }, [ready, routeKey]);

  // ---- live navigation: keep the camera on the customer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !followUser || followPaused || !userLocation) return;
    const h = userLocation.heading;
    map.easeTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: Math.max(map.getZoom(), 17),
      pitch: 50,
      bearing: typeof h === 'number' && Number.isFinite(h) ? h : map.getBearing(),
      // Keep the dot low on screen, like Google, so more of the road ahead shows.
      offset: [0, Math.round(map.getContainer().clientHeight * 0.2)],
      duration: 700,
    });
  }, [followUser, followPaused, userLocation?.lat, userLocation?.lng, userLocation?.heading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dragging the map during navigation pauses following; leaving navigation flattens the view again.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!followUser) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when navigation ends
      setFollowPaused(false);
      if (map.getPitch() > 0) map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
      return;
    }
    const pause = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setFollowPaused(true);
    };
    map.on('dragstart', pause);
    return () => {
      map.off('dragstart', pause);
    };
  }, [followUser]);

  // ---- fit the view to the pins (and the customer) when the list changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitMarkers || routeKey) return;
    const pts: [number, number][] = markers.map((m) => [m.lng, m.lat]);
    const anchor: [number, number] | null = userLocation ? [userLocation.lng, userLocation.lat] : null;
    frameMap(map, framePoints(pts, anchor));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit when the result set changes, not on every hover
  }, [markers, fitMarkers, userLocation?.lat, userLocation?.lng]);

  // ---- extra pins: dropped place (red), route start (white ring) and end (red)
  const pinsKey = pins.map((p) => `${p.kind}:${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join('|');
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    extraPins.current.forEach((m) => m.remove());
    extraPins.current = pins.map((p) => {
      const el = document.createElement('div');
      if (p.kind === 'start') {
        el.className = styles.startPin;
        return new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([p.lng, p.lat]).addTo(map);
      }
      el.className = styles.placePin;
      el.innerHTML = '<i class="fa-solid fa-location-dot" aria-hidden="true"></i>';
      return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(map);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the pin positions
  }, [pinsKey]);

  // ---- the customer's position, or a searched place
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    youRef.current?.remove();
    youRef.current = null;
    if (!userLocation) return;
    const el = document.createElement('div');
    el.className = userLocationLabel ? styles.placePin : styles.you;
    if (userLocationLabel) el.innerHTML = '<i class="fa-solid fa-location-dot" aria-hidden="true"></i>';
    else el.innerHTML = `<span class="${styles.youCone}"></span><span class="${styles.youDot}"></span>`;
    youRef.current = new maplibregl.Marker({ element: el, anchor: userLocationLabel ? 'bottom' : 'center' })
      .setLngLat([userLocation.lng, userLocation.lat])
      .setPopup(
        new maplibregl.Popup({ offset: 14, className: styles.popWrap }).setHTML(
          `<div class="${styles.pop}"><p class="${styles.popTitle}">${
            userLocationLabel ? `Searched place` : 'You are here'
          }</p>${userLocationLabel ? `<p class="${styles.popLine}">${escapeHtml(userLocationLabel)}</p>` : ''}</div>`,
        ),
      )
      .addTo(map);
  }, [userLocation?.lat, userLocation?.lng, userLocationLabel]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- point the direction cone where the customer is heading (or the map's north when unknown)
  useEffect(() => {
    const el = youRef.current?.getElement();
    if (!el) return;
    const h = userLocation?.heading;
    el.style.setProperty('--heading', `${typeof h === 'number' && Number.isFinite(h) ? h : 0}deg`);
    el.dataset.heading = typeof h === 'number' && Number.isFinite(h) ? 'on' : 'off';
  }, [userLocation?.heading, userLocation?.lat, userLocation?.lng]);

  // ---- pan to the provider the customer is looking at
  useEffect(() => {
    const map = mapRef.current;
    if (!map || selectedId == null) return;
    const m = markersRef.current.find((x) => x.id === selectedId);
    if (m && !map.getBounds().contains([m.lng, m.lat])) map.easeTo({ center: [m.lng, m.lat], duration: 500 });
  }, [selectedId]);

  // ---- searched place
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusPoint) return;
    map.flyTo({ center: [focusPoint.lng, focusPoint.lat], zoom: 15, duration: 1200, essential: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fly only when a new place is picked
  }, [focusPoint?.key]);

  // ---- other places from OpenStreetMap, loaded when the map stops moving
  const othersTags = othersEnabled ? osmTagsFor(otherPlacesQuery).map((t) => t.join('=')).join(',') : '';
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const src = () => map.getSource('others') as maplibregl.GeoJSONSource | undefined;
    const clear = () => src()?.setData({ type: 'FeatureCollection', features: [] });
    if (!othersEnabled) {
      clear();
      return;
    }
    const tags = othersTags.split(',').map((t) => t.split('=') as [string, string]);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ctrl: AbortController | null = null;
    let inflightKey: string | null = null;

    const run = async () => {
      if (map.getZoom() < OTHER_PLACES_MIN_ZOOM) {
        ctrl?.abort();
        inflightKey = null;
        clear();
        return;
      }
      const b = map.getBounds();
      const key = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((n) => n.toFixed(3)).join(',');
      if (key === inflightKey) return;
      inflightKey = key;
      ctrl?.abort();
      ctrl = new AbortController();
      try {
        const places = await fetchOsmPlaces([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()], tags, ctrl.signal);
        const own: [number, number][] = markersRef.current.map((m) => [m.lng, m.lat]);
        const features = places
          .filter((p) => !own.some((o) => metres(o, [p.lng, p.lat]) < 40))
          .map((p) => ({
            type: 'Feature' as const,
            geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
            properties: { json: JSON.stringify(p) },
          }));
        src()?.setData({ type: 'FeatureCollection', features });
        inflightKey = null;
      } catch (e) {
        if ((e as { name?: string })?.name === 'AbortError') return;
        inflightKey = null;
      }
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, 800);
    };
    schedule();
    map.on('moveend', schedule);
    return () => {
      map.off('moveend', schedule);
      if (timer) clearTimeout(timer);
      ctrl?.abort();
    };
  }, [ready, othersEnabled, othersTags]);

  const [base, setBase] = useState<BaseLayer>('default');
  const [layersOpen, setLayersOpen] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('duemet_map_base') as BaseLayer | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved choice once
      if (saved && BASE_LAYERS.some((b) => b.id === saved)) setBase(saved);
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const [id, layers] of Object.entries(RASTER_LAYERS)) {
      for (const l of layers) if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', id === base ? 'visible' : 'none');
    }
    try {
      localStorage.setItem('duemet_map_base', base);
    } catch {
      /* ignore */
    }
  }, [ready, base]);

  const toggleTilt = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !tilted;
    setTilted(next);
    map.easeTo({ pitch: next ? 55 : 0, bearing: next ? -15 : 0, zoom: next ? Math.max(map.getZoom(), 16) : map.getZoom(), duration: 800 });
  };

  return (
    <div className={`${styles.wrap} ${pickMode ? styles.picking : ''} ${className}`}>
      <div ref={box} className={styles.map} />
      {failed && (
        <div className={styles.failed}>
          <i className="fa-solid fa-map-location-dot" aria-hidden /> The map could not load. Check your connection.
        </div>
      )}

      {followUser && followPaused && (
        <button type="button" className={styles.recenter} onClick={() => setFollowPaused(false)}>
          <i className="fa-solid fa-location-arrow" aria-hidden /> Re-centre
        </button>
      )}

      <div className={styles.controls}>
        {onLocate && (
          <button type="button" className={styles.ctrl} onClick={onLocate} disabled={locating} aria-label="Use my location" title="Show my location">
            <i className={`fa-solid ${locating ? 'fa-spinner fa-spin' : 'fa-location-crosshairs'}`} />
          </button>
        )}
        <div className={styles.layersWrap}>
          <button
            type="button"
            className={`${styles.ctrl} ${base !== 'default' ? styles.ctrlOn : ''}`}
            aria-label="Map layers"
            aria-expanded={layersOpen}
            title="Map type"
            onClick={() => setLayersOpen((v) => !v)}
          >
            <i className="fa-solid fa-layer-group" />
          </button>
          {layersOpen && (
            <div className={styles.layersMenu} role="menu">
              {BASE_LAYERS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={base === b.id}
                  className={`${styles.layerOpt} ${base === b.id ? styles.layerOptOn : ''}`}
                  onClick={() => {
                    setBase(b.id);
                    setLayersOpen(false);
                  }}
                >
                  <span className={`${styles.layerThumb} ${styles[`thumb_${b.id}`]}`}>
                    <i className={`fa-solid ${b.icon}`} aria-hidden />
                  </span>
                  {b.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className={styles.ctrl} aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn()}>+</button>
        <button type="button" className={styles.ctrl} aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut()}>−</button>
        <button
          type="button"
          className={`${styles.ctrl} ${tilted ? styles.ctrlOn : ''}`}
          aria-label={tilted ? 'Flat view' : '3D view'}
          aria-pressed={tilted}
          title={tilted ? 'Flat view' : '3D buildings'}
          onClick={toggleTilt}
        >
          <span className={styles.ctrlText}>{tilted ? '2D' : '3D'}</span>
        </button>
      </div>

    </div>
  );
}
