'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import t from '../tools.module.css';
import s from './frozen.module.css';

type Item = { id: number; name: string; where?: string | null; frozen: boolean };
type Group = { kind: 'branches' | 'staff' | 'areas'; label: string; limit: number; frozenCount: number; items: Item[] };

const ICON: Record<Group['kind'], string> = { branches: 'fa-store', staff: 'fa-users', areas: 'fa-map-location-dot' };

/**
 * Shown only when the plan has fewer places than the business uses. Extras are frozen (not bookable, hidden
 * from customers, nothing deleted). The owner picks which ones stay active.
 */
export default function FrozenItemsPanel({ onChanged }: { onChanged?: () => void }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [editing, setEditing] = useState<Group['kind'] | null>(null);
  const [keep, setKeep] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    apiFetch<Group[]>('/api/business/plan-limits').then(setGroups).catch(() => setGroups([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const over = groups.filter((g) => g.frozenCount > 0);
  if (over.length === 0) return null;

  const start = (g: Group) => {
    setErr(null);
    setEditing(g.kind);
    setKeep(g.items.filter((i) => !i.frozen).map((i) => i.id));
  };

  async function save(g: Group) {
    setBusy(true);
    setErr(null);
    try {
      const next = await apiFetch<Group[]>(`/api/business/plan-limits/${g.kind}`, { method: 'PUT', body: JSON.stringify({ keepIds: keep }) });
      setGroups(next);
      setEditing(null);
      onChanged?.();
    } catch (e) {
      setErr((e as { message?: string })?.message || 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={s.panel} aria-label="Frozen by your plan">
      <div className={s.head}>
        <i className="fa-solid fa-snowflake" aria-hidden />
        <div>
          <h3>Some items are frozen by your plan</h3>
          <p>Your plan has fewer places than you use. Frozen items can&apos;t take new bookings and are hidden from customers.
            Nothing is deleted, and bookings already made still go ahead. Choose which stay active, or upgrade to unfreeze them all.</p>
        </div>
      </div>
      {over.map((g) => {
        const open = editing === g.kind;
        return (
          <div key={g.kind} className={s.group}>
            <div className={s.groupHead}>
              <strong><i className={`fa-solid ${ICON[g.kind]}`} aria-hidden /> {g.label[0].toUpperCase() + g.label.slice(1)}</strong>
              <span>{g.limit} active allowed · {g.frozenCount} frozen</span>
              {!open && <button type="button" className={`${t.btn} ${t.btnGhost}`} onClick={() => start(g)}>Choose which stay active</button>}
            </div>
            <ul className={s.items}>
              {g.items.map((i) => {
                const on = open ? keep.includes(i.id) : !i.frozen;
                return (
                  <li key={i.id} className={on ? '' : s.off}>
                    {open ? (
                      <label>
                        <input type="checkbox" checked={on} disabled={!on && keep.length >= g.limit}
                          onChange={() => setKeep((k) => (k.includes(i.id) ? k.filter((x) => x !== i.id) : [...k, i.id]))} />
                        <span>{i.name}{i.where ? <em> · {i.where}</em> : null}</span>
                      </label>
                    ) : (
                      <span>
                        <i className={`fa-solid ${on ? 'fa-circle-check' : 'fa-snowflake'}`} aria-hidden /> {i.name}
                        {i.where ? <em> · {i.where}</em> : null}{!on && <b> Frozen</b>}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {open && (
              <div className={s.foot}>
                <span>{keep.length} of {g.limit} chosen</span>
                {err && <span className={s.err}>{err}</span>}
                <button type="button" className={`${t.btn} ${t.btnGhost}`} disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
                <button type="button" className={`${t.btn} ${t.btnPrimary}`} disabled={busy} onClick={() => save(g)}>{busy ? 'Saving…' : 'Save'}</button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
