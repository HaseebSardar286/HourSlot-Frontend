'use client';

import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import PlaceSearch from '@/components/PlaceSearch';
import {
  externalNavUrl,
  fetchRoute,
  formatDistance,
  formatDuration,
  metresBetween,
  type Route,
  type TravelMode,
} from '@/lib/routing';
import styles from './DirectionsPanel.module.css';

type Pt = { lat: number; lng: number };

/** A route end: a picked place, a provider, or the customer's own GPS position (`mine`). */
export interface Endpoint extends Pt {
  label: string;
  mine?: boolean;
}

export interface LivePos extends Pt {
  accuracy?: number;
  heading?: number | null;
}

interface Props {
  /** null = start from the customer's location. */
  initialFrom: Endpoint | null;
  initialTo: Endpoint | null;
  /** Latest known GPS position, so "Your location" needs no fresh prompt. */
  myLocation?: Pt | null;
  onClose: () => void;
  onRoute: (coords: [number, number][] | null) => void;
  /** Live GPS fixes while navigating; null when navigation stops. */
  onLivePosition: (p: LivePos | null) => void;
  onNavChange?: (navigating: boolean) => void;
  /** Ask the page to let the customer tap the map for this end. */
  onChooseOnMap?: (which: 'from' | 'to') => void;
  /** The spot tapped on the map (applied whenever `key` changes). */
  mapPick?: { which: 'from' | 'to'; endpoint: Endpoint; key: number } | null;
  /** Rank search results near here. */
  near?: Pt | null;
  /** Hidden (kept mounted) while the customer picks on the map. */
  hidden?: boolean;
  /** Current ends, so the map can pin them. */
  onEndpoints?: (from: Endpoint | null, to: Endpoint | null) => void;
}

const MODES: { id: TravelMode; icon: string; label: string }[] = [
  { id: 'car', icon: 'fa-car', label: 'Drive' },
  { id: 'bike', icon: 'fa-bicycle', label: 'Bike' },
  { id: 'foot', icon: 'fa-person-walking', label: 'Walk' },
];

const ARRIVE_M = 30;
const STEP_DONE_M = 25;
const OFF_ROUTE_M = 70;
const REROUTE_GAP_MS = 15000;

function speak(text: string) {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  } catch {
    /* voice is optional */
  }
}

function distanceToLine(p: [number, number], line: [number, number][]) {
  let best = Infinity;
  for (let i = 0; i < line.length; i += 1) {
    const d = metresBetween(p, line[i]);
    if (d < best) best = d;
  }
  return best;
}

function getGps(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation || !window.isSecureContext) {
      reject(new Error('Location needs https and a browser that can share it.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}

export default function DirectionsPanel({
  initialFrom,
  initialTo,
  myLocation = null,
  onClose,
  onRoute,
  onLivePosition,
  onNavChange,
  onChooseOnMap,
  mapPick = null,
  near = null,
  hidden = false,
  onEndpoints,
}: Props) {
  const [from, setFrom] = useState<Endpoint | null>(
    initialFrom ?? (myLocation ? { ...myLocation, label: 'Your location', mine: true } : null),
  );
  const [to, setTo] = useState<Endpoint | null>(initialTo);
  // Bumped on swap so the From/To text boxes re-mount with the new labels.
  const [fieldsKey, setFieldsKey] = useState(0);
  const [mode, setMode] = useState<TravelMode>('car');
  const [route, setRoute] = useState<Route | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [remaining, setRemaining] = useState<{ m: number; s: number; at: number } | null>(null);
  const [arrived, setArrived] = useState(false);
  const [voice, setVoice] = useState(true);
  const [navNote, setNavNote] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const watchId = useRef<number | null>(null);
  const routeRef = useRef<Route | null>(null);
  const stepRef = useRef(0);
  const lastReroute = useRef(0);
  const closest = useRef(Infinity);
  const touchY = useRef<number | null>(null);
  const voiceRef = useRef(voice);
  const toRef = useRef(to);
  const onRouteRef = useRef(onRoute);
  const onLiveRef = useRef(onLivePosition);
  const onNavRef = useRef(onNavChange);
  const onEndsRef = useRef(onEndpoints);
  useEffect(() => {
    voiceRef.current = voice;
    toRef.current = to;
    onRouteRef.current = onRoute;
    onLiveRef.current = onLivePosition;
    onNavRef.current = onNavChange;
    onEndsRef.current = onEndpoints;
  });

  // A spot tapped on the map fills the box that asked for it.
  useEffect(() => {
    if (!mapPick) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- applying a pick handed in by the page
    if (mapPick.which === 'from') setFrom(mapPick.endpoint);
    else setTo(mapPick.endpoint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapPick?.key]);

  useEffect(() => {
    onEndsRef.current?.(from, to);
  }, [from, to]);

  /** Fill a box with the customer's own position. */
  const fillMine = useCallback(async (which: 'from' | 'to') => {
    setError(null);
    try {
      const p = await getGps();
      const mine: Endpoint = { lat: p.coords.latitude, lng: p.coords.longitude, label: 'Your location', mine: true };
      if (which === 'from') setFrom(mine);
      else setTo(mine);
    } catch (e) {
      const err = e as GeolocationPositionError & Error;
      setError(
        err?.code === 1
          ? 'Location is blocked. Allow it in the browser, or type a starting place.'
          : err?.message || 'Could not find your location. Type a starting place instead.',
      );
    }
  }, []);

  // No start point given and no GPS yet: ask for it once.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off GPS request on open
    if (!from) fillMine('from');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async (origin: Pt, m: TravelMode, signal?: AbortSignal) => {
    const dest = toRef.current;
    if (!dest) return null;
    setLoading(true);
    setError(null);
    try {
      const r = await fetchRoute(origin, dest, m, signal);
      routeRef.current = r;
      stepRef.current = 0;
      closest.current = Infinity;
      setRoute(r);
      setStepIdx(0);
      setRemaining({ m: r.distance, s: r.duration, at: Date.now() + r.duration * 1000 });
      onRouteRef.current(r.coordinates);
      return r;
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return null;
      setError((e as Error)?.message || 'Could not get directions.');
      setRoute(null);
      onRouteRef.current(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Plan the route whenever both ends are set or the mode changes (navigation reroutes itself).
  useEffect(() => {
    if (navigating) return;
    if (!from || !to) {
      routeRef.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the old route when an end is removed
      setRoute(null);
      onRouteRef.current(null);
      return;
    }
    const ctrl = new AbortController();
    load(from, mode, ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from?.lat, from?.lng, to?.lat, to?.lng, mode]);

  const stopNav = useCallback(() => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setNavigating(false);
    setNavNote(null);
    onLiveRef.current(null);
    onNavRef.current?.(false);
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(
    () => () => {
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
      onRouteRef.current(null);
      onLiveRef.current(null);
      onNavRef.current?.(false);
    },
    [],
  );

  const onFix = useCallback(
    async (pos: GeolocationPosition) => {
      const here: [number, number] = [pos.coords.longitude, pos.coords.latitude];
      onLiveRef.current({ lat: here[1], lng: here[0], accuracy: pos.coords.accuracy, heading: pos.coords.heading });
      const r = routeRef.current;
      const dest = toRef.current;
      if (!r || !dest) return;

      if (metresBetween(here, [dest.lng, dest.lat]) < ARRIVE_M) {
        setArrived(true);
        if (voiceRef.current) speak(`You have arrived at ${dest.label}`);
        stopNav();
        return;
      }

      // Off the route: plan a new one from here (throttled so a jumpy GPS doesn't spam the server).
      if (distanceToLine(here, r.coordinates) > OFF_ROUTE_M && Date.now() - lastReroute.current > REROUTE_GAP_MS) {
        lastReroute.current = Date.now();
        setNavNote('Finding a new route…');
        const next = await load({ lat: here[1], lng: here[0] }, mode);
        setNavNote(null);
        if (next && voiceRef.current && next.steps[1]) speak(`New route. ${next.steps[1].instruction}`);
        return;
      }

      // A manoeuvre is done once we've been at it and are now moving away, so standing still never skips turns.
      let idx = stepRef.current;
      const dStep = metresBetween(here, r.steps[idx].location);
      if (dStep < closest.current) closest.current = dStep;
      if (idx < r.steps.length - 1 && closest.current < STEP_DONE_M && dStep > closest.current + 8) {
        idx += 1;
        closest.current = Infinity;
      }
      if (idx !== stepRef.current) {
        stepRef.current = idx;
        setStepIdx(idx);
        if (voiceRef.current) speak(r.steps[idx].instruction);
      }

      const cur = r.steps[idx];
      let m = metresBetween(here, cur.location);
      let s = cur.distance > 0 ? (m / cur.distance) * cur.duration : 0;
      for (let i = idx; i < r.steps.length; i += 1) {
        m += r.steps[i].distance;
        s += r.steps[i].duration;
      }
      setRemaining({ m, s, at: Date.now() + s * 1000 });
    },
    [mode, load, stopNav],
  );

  const startNav = () => {
    if (!navigator.geolocation || !window.isSecureContext) {
      setNavNote('Live navigation needs location access over https.');
      return;
    }
    setArrived(false);
    setShowSteps(false);
    setNavigating(true);
    onNavRef.current?.(true);
    setNavNote('Waiting for GPS…');
    lastReroute.current = Date.now();
    const first = routeRef.current?.steps[0];
    if (voice && first) speak(first.instruction);
    // Navigation always follows the real GPS, even when the route was planned from another place.
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setNavNote(null);
        const here: [number, number] = [p.coords.longitude, p.coords.latitude];
        const r = routeRef.current;
        if (r && distanceToLine(here, r.coordinates) > OFF_ROUTE_M) load({ lat: here[1], lng: here[0] }, mode);
        onFix(p);
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 15000 },
    );
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        setNavNote(null);
        onFix(p);
      },
      (err) => {
        setNavNote(
          err.code === err.PERMISSION_DENIED
            ? 'Location is blocked, so live navigation cannot follow you.'
            : 'Lost the GPS signal. Still trying…',
        );
        if (err.code === err.PERMISSION_DENIED) stopNav();
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
    setFieldsKey((k) => k + 1);
  };

  const googleUrl = to ? externalNavUrl(to, mode, from && !from.mine ? from : null) : null;

  const onHandleTouchStart = (e: TouchEvent) => {
    touchY.current = e.touches[0].clientY;
  };
  const onHandleTouchEnd = (e: TouchEvent) => {
    if (touchY.current == null) return;
    const dy = e.changedTouches[0].clientY - touchY.current;
    touchY.current = null;
    if (dy > 40) setCollapsed(true);
    else if (dy < -40) setCollapsed(false);
  };

  const step = route?.steps[stepIdx];
  const nextStep = route?.steps[stepIdx + 1];
  const eta = remaining ? new Date(remaining.at) : null;

  if (navigating && route && step) {
    return (
      <>
        <div className={styles.navTop} role="region" aria-label="Live navigation">
          <div className={styles.navTurn}>
            <i className={step.icon} aria-hidden />
            <div>
              <strong>{step.instruction}</strong>
              {nextStep && <span>Then: {nextStep.instruction}</span>}
            </div>
          </div>
          {navNote && <p className={styles.navNote}>{navNote}</p>}
        </div>
        <div className={styles.navBottom}>
          <div className={styles.navStats}>
            <strong>{remaining ? formatDuration(remaining.s) : '…'}</strong>
            <span>
              {remaining ? formatDistance(remaining.m) : ''}
              {eta ? ` · ${eta.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}
            </span>
          </div>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setVoice((v) => !v)}
            aria-pressed={voice}
            aria-label={voice ? 'Mute voice' : 'Turn voice on'}
          >
            <i className={`fa-solid ${voice ? 'fa-volume-high' : 'fa-volume-xmark'}`} />
          </button>
          {googleUrl && (
            <a className={styles.iconBtn} href={googleUrl} target="_blank" rel="noopener noreferrer" aria-label="Navigate in Google Maps" title="Navigate in Google Maps">
              <i className="fa-brands fa-google" />
            </a>
          )}
          <button type="button" className={styles.stopBtn} onClick={stopNav}>
            Exit
          </button>
        </div>
      </>
    );
  }

  return (
    <div
      className={`${styles.panel} ${collapsed ? styles.collapsed : ''}`}
      role="region"
      aria-label="Directions"
      style={hidden ? { display: 'none' } : undefined}
    >
      <button
        type="button"
        className={styles.grab}
        aria-label={collapsed ? 'Show directions' : 'Hide directions'}
        onClick={() => setCollapsed((c) => !c)}
        onTouchStart={onHandleTouchStart}
        onTouchEnd={onHandleTouchEnd}
      />

      <div className={styles.head}>
        <div className={styles.rail} aria-hidden>
          <i className="fa-regular fa-circle-dot" />
          <span />
          <i className="fa-solid fa-location-dot" />
        </div>
        <div className={styles.fields} key={`${fieldsKey}|${from?.label ?? ''}|${to?.label ?? ''}`}>
          <PlaceSearch
            field
            icon="fa-magnifying-glass"
            placeholder="Choose starting point"
            ariaLabel="From"
            defaultValue={from?.label || ''}
            onMyLocation={() => fillMine('from')}
            onChooseOnMap={onChooseOnMap ? () => onChooseOnMap('from') : undefined}
            near={near}
            onPick={(p) => setFrom({ lat: p.lat, lng: p.lon, label: p.label })}
          />
          <PlaceSearch
            field
            icon="fa-magnifying-glass"
            placeholder="Choose destination"
            ariaLabel="To"
            defaultValue={to?.label || ''}
            onMyLocation={() => fillMine('to')}
            onChooseOnMap={onChooseOnMap ? () => onChooseOnMap('to') : undefined}
            near={near}
            onPick={(p) => setTo({ lat: p.lat, lng: p.lon, label: p.label })}
          />
        </div>
        <div className={styles.headBtns}>
          <button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Close directions">
            <i className="fa-solid fa-xmark" />
          </button>
          <button type="button" className={styles.iconBtn} onClick={swap} aria-label="Swap start and destination" title="Swap">
            <i className="fa-solid fa-arrow-right-arrow-left fa-rotate-90" />
          </button>
        </div>
      </div>

      <div className={styles.modes} role="tablist" aria-label="Travel mode">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            className={`${styles.mode} ${mode === m.id ? styles.modeOn : ''}`}
            onClick={() => setMode(m.id)}
          >
            <i className={`fa-solid ${m.icon}`} aria-hidden /> {m.label}
          </button>
        ))}
      </div>

      {arrived && (
        <p className={styles.arrived}>
          <i className="fa-solid fa-flag-checkered" /> You have arrived.
        </p>
      )}

      {!from || !to ? (
        <p className={styles.muted}>{error || (!from ? 'Choose a starting point.' : 'Choose a destination.')}</p>
      ) : loading ? (
        <p className={styles.muted}>
          <i className="fa-solid fa-spinner fa-spin" /> Finding the best route…
        </p>
      ) : error ? (
        <p className={styles.error}>{error}</p>
      ) : route ? (
        <>
          <div className={styles.summary}>
            <div>
              <strong>{formatDuration(route.duration)}</strong>
              <span>{formatDistance(route.distance)} · no live traffic</span>
            </div>
            <button type="button" className={styles.goBtn} onClick={startNav}>
              <i className="fa-solid fa-location-arrow" /> Start
            </button>
          </div>
          {googleUrl && (
            <a className={styles.googleBtn} href={googleUrl} target="_blank" rel="noopener noreferrer">
              <i className="fa-brands fa-google" aria-hidden /> Navigate in Google Maps
              <small>live traffic &amp; voice</small>
            </a>
          )}
          {navNote && <p className={styles.note}>{navNote}</p>}
          <button type="button" className={styles.linkBtn} onClick={() => setShowSteps((v) => !v)} aria-expanded={showSteps}>
            <i className="fa-solid fa-list-ol" /> {showSteps ? 'Hide steps' : `Steps (${route.steps.length})`}
          </button>
          {showSteps && (
            <ol className={styles.steps}>
              {route.steps.map((s, i) => (
                <li key={i}>
                  <i className={s.icon} aria-hidden />
                  <span>{s.instruction}</span>
                  {s.distance > 0 && <em>{formatDistance(s.distance)}</em>}
                </li>
              ))}
            </ol>
          )}
        </>
      ) : null}
    </div>
  );
}
