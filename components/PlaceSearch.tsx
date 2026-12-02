'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { parseCoordinates, reverseGeocode, searchPlaces, type GeoResult } from '@/lib/geocode';
import styles from './PlaceSearch.module.css';

export interface PlacePick {
  lat: number;
  lon: number;
  /** Short name for the chip, e.g. "Clifton, Karachi". */
  label: string;
}

interface Props {
  onPick: (p: PlacePick) => void;
  className?: string;
  placeholder?: string;
  /** Starting text, e.g. the place already chosen. */
  defaultValue?: string;
  /** Font Awesome icon on the left. */
  icon?: string;
  /** Adds a "Your location" choice at the top of the list (directions From/To boxes). */
  onMyLocation?: () => void;
  /** Adds a "Choose on map" choice: the next tap on the map picks the spot. */
  onChooseOnMap?: () => void;
  /** Rank results near this point (customer or map centre). */
  near?: { lat: number; lng: number } | null;
  /** Compact boxed field instead of the floating search bar. */
  field?: boolean;
  ariaLabel?: string;
}

/**
 * Search any place on two free OpenStreetMap engines (Photon + Nominatim). Pasting coordinates or a
 * Google Maps link jumps to that exact spot, which is the dependable way to reach a house number.
 */
export default function PlaceSearch({
  onPick,
  className,
  placeholder = 'Search a place, street, or paste a Google Maps link',
  defaultValue = '',
  icon = 'fa-map-location-dot',
  onMyLocation,
  onChooseOnMap,
  near = null,
  field = false,
  ariaLabel = 'Search any place on the map',
}: Props) {
  const [q, setQ] = useState(defaultValue);
  const listId = useId();
  const [rows, setRows] = useState<GeoResult[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const nearRef = useRef(near);
  useEffect(() => {
    nearRef.current = near;
  }, [near]);

  async function lookup(text: string) {
    ctrl.current?.abort();
    const mine = new AbortController();
    ctrl.current = mine;
    setBusy(true);
    setNote(null);
    try {
      const coords = parseCoordinates(text);
      const found = coords ? [await reverseGeocode(coords.lat, coords.lon)] : await searchPlaces(text, nearRef.current, mine.signal);
      if (mine.signal.aborted) return;
      setRows(found);
      setActive(found.length ? 0 : -1);
      setOpen(true);
      if (found.length === 0) {
        setNote('Not found. Try a nearby landmark, paste a Google Maps link, or choose on the map.');
      }
    } catch {
      if (mine.signal.aborted) return;
      setRows([]);
      setOpen(true);
      setNote('Place search is busy. Try again in a moment.');
    } finally {
      if (!mine.signal.aborted) setBusy(false);
    }
  }

  function onChange(text: string) {
    setQ(text);
    if (timer.current) clearTimeout(timer.current);
    const t = text.trim();
    if (parseCoordinates(t)) {
      lookup(t);
      return;
    }
    if (t.length < 3) {
      ctrl.current?.abort();
      setRows([]);
      setNote(null);
      setOpen(Boolean(onMyLocation || onChooseOnMap));
      setBusy(false);
      return;
    }
    timer.current = setTimeout(() => lookup(t), 450);
  }

  function pick(r: GeoResult) {
    setQ(r.label);
    setOpen(false);
    onPick({ lat: r.lat, lon: r.lon, label: r.label });
  }

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      if (timer.current) clearTimeout(timer.current);
      ctrl.current?.abort();
    };
  }, []);

  const hasExtras = Boolean(onMyLocation || onChooseOnMap);

  return (
    <div ref={box} className={`${styles.wrap} ${field ? styles.field : ''} ${className || ''}`}>
      <form
        className={styles.bar}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (active >= 0 && rows[active]) pick(rows[active]);
          else if (rows[0] && open) pick(rows[0]);
          else if (q.trim().length >= 3) lookup(q.trim());
        }}
      >
        <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : icon}`} aria-hidden />
        <input
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => {
            if (hasExtras) e.currentTarget.select();
            if (rows.length > 0 || hasExtras) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open || rows.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(rows.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          role="combobox"
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
        />
        {q && (
          <button
            type="button"
            className={styles.clear}
            aria-label="Clear place search"
            onClick={() => {
              ctrl.current?.abort();
              setQ('');
              setRows([]);
              setNote(null);
              setOpen(false);
              setBusy(false);
            }}
          >
            <i className="fa-solid fa-xmark" />
          </button>
        )}
      </form>
      {open && (rows.length > 0 || note || hasExtras) && (
        <ul id={listId} className={styles.list} role="listbox">
          {onMyLocation && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                className={styles.item}
                onClick={() => {
                  setQ('Your location');
                  setOpen(false);
                  onMyLocation();
                }}
              >
                <i className="fa-solid fa-location-crosshairs" aria-hidden style={{ color: '#2563eb' }} />
                <span>
                  <strong>Your location</strong>
                </span>
              </button>
            </li>
          )}
          {onChooseOnMap && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                className={styles.item}
                onClick={() => {
                  setOpen(false);
                  onChooseOnMap();
                }}
              >
                <i className="fa-solid fa-map-pin" aria-hidden style={{ color: '#ea4335' }} />
                <span>
                  <strong>Choose on map</strong>
                  <em>Tap the exact spot, e.g. a house or gate</em>
                </span>
              </button>
            </li>
          )}
          {rows.map((r, i) => (
            <li key={`${r.lat},${r.lon},${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={`${styles.item} ${i === active ? styles.itemOn : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(r)}
              >
                <i className={`fa-solid ${r.kind === 'coords' ? 'fa-crosshairs' : 'fa-location-dot'}`} aria-hidden />
                <span>
                  <strong>{r.title}</strong>
                  {r.detail && <em>{r.detail}</em>}
                </span>
              </button>
            </li>
          ))}
          {note && <li className={styles.note}>{note}</li>}
          {(rows.length > 0 || note) && <li className={styles.credit}>Places from OpenStreetMap</li>}
        </ul>
      )}
    </div>
  );
}
