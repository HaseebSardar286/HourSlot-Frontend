'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { fetchCountries, fetchCurrencies, fetchTimezones, type CountryView, type CurrencyView } from '@/lib/geo';
import s from '@/components/workspace/tools.module.css';
import st from './settings.module.css';

type Setting = {
  key: string;
  group: 'brand' | 'access' | 'booking' | 'region';
  type: 'STRING' | 'TEXT' | 'EMAIL' | 'URL' | 'BOOL' | 'INT' | 'LIST';
  label: string;
  help: string | null;
  min: number | null;
  max: number | null;
  value: string | number | boolean;
  defaultValue: string | number | boolean;
};

const GROUPS: { id: Setting['group']; title: string; icon: string; intro: string }[] = [
  { id: 'brand', title: 'Brand & contact', icon: 'fa-id-card', intro: 'How Duemet presents itself on public pages, the Help Centre and in search engines.' },
  { id: 'access', title: 'Sign-ups & access', icon: 'fa-door-open', intro: 'Who can create accounts, and maintenance mode.' },
  { id: 'booking', title: 'Booking rules', icon: 'fa-calendar-check', intro: 'Platform-wide defaults. Businesses that set their own values keep theirs.' },
  { id: 'region', title: 'Regional defaults', icon: 'fa-earth-asia', intro: 'Where Duemet operates and the defaults for new businesses.' },
];

const errText = (e: unknown, f: string) => (e as { message?: string })?.message || f;

/** Super admin: every platform setting, grouped. Each one is used by the app (none are decorative). */
export default function AdminSettingsPage() {
  const [rows, setRows] = useState<Setting[]>([]);
  const [draft, setDraft] = useState<Record<string, string | number | boolean>>({});
  const [countries, setCountries] = useState<CountryView[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyView[]>([]);
  const [timezones, setTimezones] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Setting['group']>('brand');

  const apply = (list: Setting[] | undefined) => {
    if (!Array.isArray(list)) {
      setError('The server did not send the settings list. Restart the backend so it runs the latest code, then reload this page.');
      return;
    }
    setRows(list);
    setDraft(Object.fromEntries(list.map((r) => [r.key, r.value])));
  };

  useEffect(() => {
    Promise.all([
      apiFetch<{ settings: Setting[] }>('/api/admin/settings'),
      fetchCountries().catch(() => []),
      fetchCurrencies(false).catch(() => []),
    ])
      .then(([r, c, cur]) => { apply(r.settings); setCountries(c); setCurrencies(cur); })
      .catch((e) => setError(errText(e, 'Could not load settings.')))
      .finally(() => setLoading(false));
  }, []);

  const defaultCountry = String(draft['region.defaultCountry'] || 'PK');
  useEffect(() => {
    fetchTimezones(defaultCountry).then(setTimezones).catch(() => setTimezones([]));
  }, [defaultCountry]);

  const changed = useMemo(() => rows.filter((r) => String(draft[r.key]) !== String(r.value)), [rows, draft]);
  const set = (key: string, v: string | number | boolean) => setDraft((d) => ({ ...d, [key]: v }));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = { settings: Object.fromEntries(changed.map((r) => [r.key, draft[r.key]])) };
      const r = await apiFetch<{ settings: Setting[] }>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(body) });
      apply(r.settings);
      setNotice(`Saved ${changed.length} ${changed.length === 1 ? 'setting' : 'settings'}. They apply straight away.`);
    } catch (e) {
      setError(errText(e, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  }

  const list = (key: string) => String(draft[key] || '').split(',').map((x) => x.trim()).filter(Boolean);
  const toggleInList = (key: string, code: string) => {
    const cur = list(key);
    set(key, (cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code]).join(','));
  };

  function field(r: Setting) {
    const v = draft[r.key];
    const dirty = String(v) !== String(r.value);
    const label = <span className={s.label}>{r.label}{dirty && <em className={st.dirty}> · changed</em>}</span>;

    if (r.type === 'BOOL') {
      return (
        <div key={r.key} className={`${st.row} ${st.switchRow}`}>
          <div>
            <strong>{r.label}{dirty && <em className={st.dirty}> · changed</em>}</strong>
            {r.help && <p>{r.help}</p>}
          </div>
          <button type="button" role="switch" aria-checked={v === true} aria-label={r.label}
            className={`${st.switch} ${v === true ? st.switchOn : ''}`} onClick={() => set(r.key, v !== true)}><span /></button>
        </div>
      );
    }
    if (r.key === 'region.operatingCountries') {
      const chosen = list(r.key);
      return (
        <div key={r.key} className={`${s.field} ${s.fieldFull}`}>
          {label}
          <div className={st.chips}>
            {chosen.length === 0 && <span className={st.dim}>Everywhere (no limit)</span>}
            {chosen.map((c) => (
              <span key={c} className={st.chip}>{countries.find((x) => x.code === c)?.name || c}
                <button type="button" aria-label={`Remove ${c}`} onClick={() => toggleInList(r.key, c)}>×</button></span>
            ))}
          </div>
          <select className={s.select} value="" onChange={(e) => e.target.value && toggleInList(r.key, e.target.value)}>
            <option value="">Add a country…</option>
            {countries.filter((c) => !chosen.includes(c.code)).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          {r.help && <span className={s.hint}>{r.help}</span>}
        </div>
      );
    }
    if (r.key === 'supported_currencies') {
      const chosen = list(r.key);
      return (
        <div key={r.key} className={`${s.field} ${s.fieldFull}`}>
          {label}
          <div className={st.chips}>
            {chosen.map((c) => (
              <span key={c} className={st.chip}>{c}
                <button type="button" aria-label={`Remove ${c}`} onClick={() => toggleInList(r.key, c)}>×</button></span>
            ))}
          </div>
          <select className={s.select} value="" onChange={(e) => e.target.value && toggleInList(r.key, e.target.value)}>
            <option value="">Add a currency…</option>
            {currencies.filter((c) => !chosen.includes(c.code)).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
          </select>
        </div>
      );
    }
    if (r.key === 'region.defaultCountry') {
      return (
        <label key={r.key} className={s.field}>{label}
          <select className={s.select} value={String(v)} onChange={(e) => set(r.key, e.target.value)}>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          {r.help && <span className={s.hint}>{r.help}</span>}
        </label>
      );
    }
    if (r.key === 'region.defaultTimezone') {
      const opts = timezones.includes(String(v)) ? timezones : [String(v), ...timezones];
      return (
        <label key={r.key} className={s.field}>{label}
          <select className={s.select} value={String(v)} onChange={(e) => set(r.key, e.target.value)}>
            {opts.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          {r.help && <span className={s.hint}>{r.help}</span>}
        </label>
      );
    }
    if (r.key === 'default_currency') {
      return (
        <label key={r.key} className={s.field}>{label}
          <select className={s.select} value={String(v)} onChange={(e) => set(r.key, e.target.value)}>
            {list('supported_currencies').map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {r.help && <span className={s.hint}>{r.help}</span>}
        </label>
      );
    }
    if (r.key === 'region.defaultLanguage') {
      return (
        <label key={r.key} className={s.field}>{label}
          <select className={s.select} value={String(v)} onChange={(e) => set(r.key, e.target.value)}>
            <option value="en">English</option>
            <option value="ur">اردو (Urdu)</option>
          </select>
          {r.help && <span className={s.hint}>{r.help}</span>}
        </label>
      );
    }
    const wide = r.type === 'TEXT';
    return (
      <label key={r.key} className={`${s.field} ${wide ? s.fieldFull : ''}`}>{label}
        {wide ? (
          <textarea className={s.textarea} rows={2} maxLength={r.max || undefined} value={String(v ?? '')} onChange={(e) => set(r.key, e.target.value)} />
        ) : (
          <input className={s.input} type={r.type === 'INT' ? 'number' : r.type === 'EMAIL' ? 'email' : r.type === 'URL' ? 'url' : 'text'}
            min={r.min ?? undefined} max={r.type === 'INT' ? r.max ?? undefined : undefined} maxLength={r.type !== 'INT' ? r.max ?? undefined : undefined}
            placeholder={r.type === 'URL' ? 'https://' : undefined}
            value={String(v ?? '')} onChange={(e) => set(r.key, r.type === 'INT' ? e.target.value : e.target.value)} />
        )}
        {r.help && <span className={s.hint}>{r.help}{r.type === 'INT' && r.min != null ? ` (${r.min}–${r.max})` : ''}</span>}
      </label>
    );
  }

  const group = GROUPS.find((g) => g.id === tab)!;
  const groupRows = rows.filter((r) => r.group === tab);

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1>Platform settings</h1>
          <p>Every setting here is used by the app straight away. Changes are recorded in the audit log.</p>
        </div>
      </header>
      {error && <div className={`${s.alert} ${s.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> {error}</div>}
      {notice && <div className={`${s.alert} ${s.alertOk}`} role="status"><i className="fa-solid fa-circle-check" /> {notice}</div>}

      <div className={s.tabs} role="tablist" aria-label="Settings group">
        {GROUPS.map((g) => {
          const n = changed.filter((r) => r.group === g.id).length;
          return (
            <button key={g.id} type="button" role="tab" aria-selected={tab === g.id} className={tab === g.id ? s.tabOn : ''} onClick={() => setTab(g.id)}>
              <i className={`fa-solid ${g.icon}`} /> {g.title}{n > 0 ? ` (${n})` : ''}
            </button>
          );
        })}
      </div>

      <section className={s.panel}>
        <div className={s.panelHead}>
          <div className={s.panelHeadText}><h2>{group.title}</h2><p>{group.intro}</p></div>
        </div>
        <div className={s.panelBody}>
          {loading ? [0, 1, 2].map((i) => <div key={i} className={s.skel} style={{ height: 52, marginBottom: 10 }} />) : (
            <>
              <div className={st.switches}>{groupRows.filter((r) => r.type === 'BOOL').map(field)}</div>
              <div className={s.fieldGrid}>{groupRows.filter((r) => r.type !== 'BOOL').map(field)}</div>
            </>
          )}
        </div>
        <div className={`${s.panelFoot} ${st.saveBar}`}>
          <span>{changed.length === 0 ? 'No unsaved changes.' : `${changed.length} unsaved ${changed.length === 1 ? 'change' : 'changes'}`}</span>
          <div className={s.btnRow}>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={!changed.length || saving} onClick={() => apply(rows)}>Undo</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!changed.length || saving} onClick={save}>{saving ? 'Saving…' : 'Save settings'}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
