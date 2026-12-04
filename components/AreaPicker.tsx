'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import styles from './AreaPicker.module.css';

export type PickedArea = { id: number; name: string; city?: string | null; countryCode?: string | null };

type Result = {
  id?: number;
  osmKey?: string | null;
  name: string;
  city?: string | null;
  region?: string | null;
  countryCode?: string | null;
  lat?: number | null;
  lon?: number | null;
  saved: boolean;
  kind?: string;
};

/**
 * Type-to-search area (neighbourhood) picker. Areas come from OpenStreetMap worldwide; picking a new one saves it
 * so everyone shares the same area. {@code savedOnly} limits it to areas already in use (e.g. filters for guests).
 */
export default function AreaPicker({ value, onChange, country, city, placeholder = 'Search an area, e.g. DHA Phase 6', savedOnly = false, id }: {
  value: PickedArea | null;
  onChange: (area: PickedArea | null) => void;
  country?: string | null;
  city?: string | null;
  placeholder?: string;
  savedOnly?: boolean;
  id?: string;
}) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => { document.removeEventListener('mousedown', close); if (timer.current) clearTimeout(timer.current); };
  }, []);

  function search(text: string) {
    setQ(text);
    setErr(null);
    if (timer.current) clearTimeout(timer.current);
    if (text.trim().length < 2) {
      seq.current++;
      setRows([]);
      setOpen(false);
      return;
    }
    timer.current = setTimeout(async () => {
      const mine = ++seq.current;
      setBusy(true);
      try {
        const params = new URLSearchParams({ q: text.trim() });
        if (country) params.set('country', country);
        if (city) params.set('city', city);
        const found = await apiFetch<Result[]>(`/api/public/geo/areas/search?${params}`, { skipAuth: true });
        if (mine !== seq.current) return;
        setRows(savedOnly ? found.filter((r) => r.saved) : found);
        setActive(0);
        setOpen(true);
      } catch {
        if (mine === seq.current) setErr('Area search is busy. Try again in a moment.');
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 400);
  }

  async function pick(r: Result) {
    setOpen(false);
    setErr(null);
    if (r.id) {
      onChange({ id: r.id, name: r.name, city: r.city, countryCode: r.countryCode });
      setQ('');
      return;
    }
    setBusy(true);
    try {
      const saved = await apiFetch<Result & { id: number }>('/api/geo/areas/resolve', { method: 'POST', body: JSON.stringify(r) });
      onChange({ id: saved.id, name: saved.name, city: saved.city, countryCode: saved.countryCode });
      setQ('');
    } catch (e) {
      setErr((e as { message?: string })?.message || 'Could not use that area. Try another.');
    } finally {
      setBusy(false);
    }
  }

  if (value) {
    return (
      <div className={styles.chosen}>
        <i className="fa-solid fa-location-dot" aria-hidden />
        <span><strong>{value.name}</strong>{value.city && value.city !== value.name ? `, ${value.city}` : ''}</span>
        <button type="button" onClick={() => onChange(null)} aria-label="Change area">Change</button>
      </div>
    );
  }

  return (
    <div ref={box} className={styles.wrap}>
      <div className={styles.bar}>
        <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-magnifying-glass'}`} aria-hidden />
        <input id={id} value={q} placeholder={placeholder} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={listId}
          onChange={(e) => search(e.target.value)} onFocus={() => rows.length > 0 && setOpen(true)}
          onKeyDown={(e) => {
            if (!open || rows.length === 0) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); void pick(rows[active]); }
            else if (e.key === 'Escape') setOpen(false);
          }} />
      </div>
      {open && (
        <ul id={listId} className={styles.list} role="listbox">
          {rows.length === 0 && <li className={styles.note}>No area found. Try a nearby area or check the spelling.</li>}
          {rows.map((r, i) => (
            <li key={r.id ?? r.osmKey ?? i} role="option" aria-selected={i === active}>
              <button type="button" className={`${styles.item} ${i === active ? styles.itemOn : ''}`} onMouseEnter={() => setActive(i)} onClick={() => pick(r)}>
                <i className="fa-solid fa-location-dot" aria-hidden />
                <span>
                  <strong>{r.name}</strong>
                  <em>{[r.city !== r.name ? r.city : null, r.region, r.countryCode].filter(Boolean).join(', ')}</em>
                </span>
                {!r.saved && <span className={styles.newTag}>New</span>}
              </button>
            </li>
          ))}
          {!savedOnly && <li className={styles.credit}>Areas from OpenStreetMap</li>}
        </ul>
      )}
      {err && <p className={styles.err}>{err}</p>}
    </div>
  );
}
