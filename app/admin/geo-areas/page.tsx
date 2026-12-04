'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { fetchCountries, type CountryView } from '@/lib/geo';
import Modal from '@/components/Modal';
import s from '@/components/workspace/tools.module.css';

type Area = {
  id: number;
  name: string;
  city: string;
  region: string | null;
  countryCode: string;
  lat: number | null;
  lon: number | null;
  status: 'ACTIVE' | 'HIDDEN' | 'MERGED';
  source: 'OSM' | 'ADMIN';
  osmKey: string | null;
  mergedIntoId: number | null;
  usage: number;
};

type Form = { id?: number; name: string; city: string; region: string; countryCode: string; latitude: string; longitude: string };

const errText = (e: unknown, f: string) => (e as { message?: string })?.message || f;

/**
 * Super admin: areas (neighbourhoods). Most arrive automatically from OpenStreetMap when a business or customer picks
 * one; here you can tidy them: hide, edit, merge duplicates, or add one OpenStreetMap is missing.
 */
export default function AdminAreasPage() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [countries, setCountries] = useState<CountryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('');
  const [show, setShow] = useState<'ACTIVE' | 'HIDDEN' | 'MERGED' | 'ALL'>('ACTIVE');
  const [form, setForm] = useState<Form | null>(null);
  const [merging, setMerging] = useState<Area | null>(null);
  const [mergeQ, setMergeQ] = useState('');
  const [mergeInto, setMergeInto] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setAreas(await apiFetch<Area[]>('/api/admin/geo-areas/overview'));
      setError(null);
    } catch (e) {
      setError(errText(e, 'Could not load areas.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
    fetchCountries().then(setCountries).catch(() => setCountries([]));
  }, [load]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return areas.filter((a) => (show === 'ALL' || a.status === show) && (!country || a.countryCode === country)
      && (!t || `${a.name} ${a.city} ${a.region || ''}`.toLowerCase().includes(t)));
  }, [areas, q, country, show]);

  const countryName = (c: string) => countries.find((x) => x.code === c)?.name || c;
  const usedCountries = useMemo(() => [...new Set(areas.map((a) => a.countryCode))].sort(), [areas]);

  async function setStatus(a: Area, status: 'ACTIVE' | 'HIDDEN') {
    try {
      await apiFetch(`/api/admin/geo-areas/${a.id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
      setNotice(status === 'HIDDEN' ? `${a.name} is hidden from searches. Places already using it keep it.` : `${a.name} is shown again.`);
      void load();
    } catch (e) {
      setError(errText(e, 'Could not update the area.'));
    }
  }

  async function saveForm() {
    if (!form) return;
    try {
      const body = {
        name: form.name.trim(), city: form.city.trim(), region: form.region.trim() || null, countryCode: form.countryCode,
        latitude: form.latitude ? Number(form.latitude) : null, longitude: form.longitude ? Number(form.longitude) : null,
        slug: `${form.name}-${form.city}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), status: 'ACTIVE',
      };
      if (form.id) await apiFetch(`/api/admin/geo-areas/${form.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await apiFetch('/api/admin/geo-areas', { method: 'POST', body: JSON.stringify(body) });
      setNotice(form.id ? `${form.name} saved.` : `${form.name} added. Businesses can now find it when searching.`);
      setForm(null);
      void load();
    } catch (e) {
      setError(errText(e, 'Could not save the area.'));
    }
  }

  async function doMerge() {
    if (!merging || !mergeInto) return;
    try {
      const r = await apiFetch<{ moved: number; into: { name: string } }>(`/api/admin/geo-areas/${merging.id}/merge`, {
        method: 'POST', body: JSON.stringify({ intoId: mergeInto }),
      });
      setNotice(`${merging.name} merged into ${r.into.name}; ${r.moved} ${r.moved === 1 ? 'place' : 'places'} moved over.`);
      setMerging(null);
      void load();
    } catch (e) {
      setError(errText(e, 'Could not merge.'));
    }
  }

  const mergeOptions = useMemo(() => {
    if (!merging) return [];
    const t = mergeQ.trim().toLowerCase();
    return areas.filter((a) => a.id !== merging.id && a.status === 'ACTIVE' && a.countryCode === merging.countryCode
      && (!t || `${a.name} ${a.city}`.toLowerCase().includes(t))).slice(0, 30);
  }, [areas, merging, mergeQ]);

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1>Areas</h1>
          <p>
            Areas come from OpenStreetMap automatically: when a business or customer picks one, it&apos;s saved here, so
            everyone shares the same area worldwide. Hide or merge messy ones, or add an area OpenStreetMap is missing.
            Countries, regions and cities come from the built-in world list.
          </p>
        </div>
        <div className={s.headActions}>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`}
            onClick={() => setForm({ name: '', city: '', region: '', countryCode: usedCountries[0] || 'PK', latitude: '', longitude: '' })}>
            <i className="fa-solid fa-plus" /> Add area
          </button>
        </div>
      </header>
      {error && <div className={`${s.alert} ${s.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> {error}</div>}
      {notice && <div className={`${s.alert} ${s.alertOk}`} role="status"><i className="fa-solid fa-circle-check" /> {notice}</div>}

      <section className={s.panel}>
        <div className={s.toolbar} style={{ gap: 10, flexWrap: 'wrap' }}>
          <input className={s.input} style={{ maxWidth: 280 }} placeholder="Search area or city" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={s.select} style={{ maxWidth: 220 }} value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">All countries</option>
            {usedCountries.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}
          </select>
          <div className={s.tabs} role="tablist" aria-label="Status">
            {(['ACTIVE', 'HIDDEN', 'MERGED', 'ALL'] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={show === k} className={show === k ? s.tabOn : ''} onClick={() => setShow(k)}>
                {k === 'ACTIVE' ? 'In use' : k === 'HIDDEN' ? 'Hidden' : k === 'MERGED' ? 'Merged' : 'All'}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className={s.panelBody}>{[0, 1, 2].map((i) => <div key={i} className={s.skel} style={{ height: 48 }} />)}</div>
        ) : shown.length === 0 ? (
          <div className={s.empty} style={{ padding: 32 }}>No areas here yet. They appear as businesses and customers pick them.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.86rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                  {['Area', 'City / region', 'Country', 'Source', 'Used by', ''].map((h) => <th key={h} style={{ padding: '10px 14px', fontSize: '.74rem', textTransform: 'uppercase', color: '#64748b' }}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} style={{ borderTop: '1px solid var(--border-color)', opacity: a.status === 'ACTIVE' ? 1 : 0.65 }}>
                    <td style={{ padding: '10px 14px' }}>
                      <strong>{a.name}</strong>
                      {a.status !== 'ACTIVE' && <span className={`${s.chip} ${s.chipSlate}`} style={{ marginLeft: 8 }}>{a.status === 'HIDDEN' ? 'Hidden' : 'Merged'}</span>}
                    </td>
                    <td style={{ padding: '10px 14px' }}>{a.city}{a.region ? `, ${a.region}` : ''}</td>
                    <td style={{ padding: '10px 14px' }}>{countryName(a.countryCode)}</td>
                    <td style={{ padding: '10px 14px' }}>
                      {a.source === 'OSM'
                        ? <span className={`${s.chip} ${s.chipBlue}`} title={a.osmKey || ''}>OpenStreetMap</span>
                        : <span className={`${s.chip} ${s.chipAmber}`}>Added by admin</span>}
                    </td>
                    <td style={{ padding: '10px 14px' }}>{a.usage === 0 ? <span style={{ color: '#94a3b8' }}>—</span> : `${a.usage} ${a.usage === 1 ? 'place' : 'places'}`}</td>
                    <td style={{ padding: '10px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {a.status !== 'MERGED' && (
                        <>
                          <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`}
                            onClick={() => setForm({ id: a.id, name: a.name, city: a.city, region: a.region || '', countryCode: a.countryCode, latitude: a.lat == null ? '' : String(a.lat), longitude: a.lon == null ? '' : String(a.lon) })}>Edit</button>
                          <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => { setMerging(a); setMergeQ(a.name); setMergeInto(null); }}>Merge</button>
                          <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => setStatus(a, a.status === 'HIDDEN' ? 'ACTIVE' : 'HIDDEN')}>
                            {a.status === 'HIDDEN' ? 'Show' : 'Hide'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={!!form} title={form?.id ? `Edit ${form.name}` : 'Add an area'} onClose={() => setForm(null)}
        footer={
          <div className={s.btnRow}>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setForm(null)}>Cancel</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!form?.name.trim() || !form?.city.trim()} onClick={saveForm}>Save area</button>
          </div>
        }>
        {form && (
          <div className={s.fieldGrid}>
            {!form.id && <p className={`${s.hint} ${s.fieldFull}`} style={{ margin: 0 }}>Only needed when OpenStreetMap doesn&apos;t have the area. Search first: most areas are already there.</p>}
            <label className={s.field}><span className={s.label}>Area name</span><input className={s.input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. DHA Phase 6" /></label>
            <label className={s.field}><span className={s.label}>City</span><input className={s.input} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Karachi" /></label>
            <label className={s.field}><span className={s.label}>Region (optional)</span><input className={s.input} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} placeholder="e.g. Sindh" /></label>
            <label className={s.field}><span className={s.label}>Country</span>
              <select className={s.select} value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value })}>
                {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </label>
            <label className={s.field}><span className={s.label}>Latitude (optional)</span><input className={s.input} value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="24.80" /></label>
            <label className={s.field}><span className={s.label}>Longitude (optional)</span><input className={s.input} value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="67.06" /></label>
          </div>
        )}
      </Modal>

      <Modal open={!!merging} title={merging ? `Merge "${merging.name}" into another area` : ''} onClose={() => setMerging(null)}
        footer={
          <div className={s.btnRow}>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setMerging(null)}>Cancel</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!mergeInto} onClick={doMerge}>Merge</button>
          </div>
        }>
        {merging && (
          <div className={s.stack}>
            <p style={{ margin: 0 }}>
              Use this for duplicates (e.g. &ldquo;DHA Ph 6&rdquo; and &ldquo;DHA Phase 6&rdquo;). Everything using <strong>{merging.name}</strong>
              {merging.usage ? ` (${merging.usage} ${merging.usage === 1 ? 'place' : 'places'})` : ''} moves to the area you keep, and this one is retired.
            </p>
            <input className={s.input} value={mergeQ} onChange={(e) => setMergeQ(e.target.value)} placeholder="Find the area to keep" />
            <div style={{ display: 'grid', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
              {mergeOptions.length === 0 && <span className={s.hint}>No other areas match in {countryName(merging.countryCode)}.</span>}
              {mergeOptions.map((a) => (
                <label key={a.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', border: '1px solid var(--border-color)', borderRadius: 8, cursor: 'pointer', background: mergeInto === a.id ? '#eff6ff' : '#fff' }}>
                  <input type="radio" name="mergeInto" checked={mergeInto === a.id} onChange={() => setMergeInto(a.id)} />
                  <span><strong>{a.name}</strong>, {a.city} <span className={s.hint}>· {a.usage} {a.usage === 1 ? 'place' : 'places'}</span></span>
                </label>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
