'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import s from '@/components/workspace/tools.module.css';
import tb from './test-businesses.module.css';

type TestBiz = {
  id: number;
  name: string;
  slug: string;
  plan: string | null;
  visible: boolean;
  ownerEmail: string | null;
  password: string;
  branches: number;
  staff: number;
};
type Login = { name?: string; plan?: string; email: string; password: string };

const PLAN_ORDER = ['STARTER', 'STUDIO', 'BUSINESS', 'CHAIN'];
const planName = (p: string | null) => (p ? p[0] + p.slice(1).toLowerCase() : '—');
const errText = (e: unknown, f: string) => (e as { message?: string })?.message || f;

/** Super admin: four test businesses (one per plan) to try the live platform; hidden from customers until shown. */
export default function TestBusinessesPage() {
  const [rows, setRows] = useState<TestBiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logins, setLogins] = useState<Login[]>([]);

  const sorted = [...rows].sort((a, b) => PLAN_ORDER.indexOf(a.slug.split('-').pop()!.toUpperCase()) - PLAN_ORDER.indexOf(b.slug.split('-').pop()!.toUpperCase()));

  const load = useCallback(() => {
    apiFetch<TestBiz[]>('/api/admin/test-businesses')
      .then(setRows)
      .catch((e) => setError(errText(e, 'Could not load test businesses.')))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try { await fn(); } catch (e) { setError(errText(e, 'Something went wrong.')); } finally { setBusy(null); }
  }

  const seed = () => run('seed', async () => {
    const r = await apiFetch<{ created: Login[]; businesses: TestBiz[] }>('/api/admin/test-businesses/seed', { method: 'POST' });
    setRows(r.businesses);
    setLogins(r.created);
  });
  const toggle = (b: TestBiz) => run(`v${b.id}`, async () => {
    setRows(await apiFetch<TestBiz[]>(`/api/admin/test-businesses/${b.id}/visibility`, { method: 'PUT', body: JSON.stringify({ visible: !b.visible }) }));
  });
  const reset = (b: TestBiz) => run(`p${b.id}`, async () => {
    const r = await apiFetch<Login>(`/api/admin/test-businesses/${b.id}/reset-password`, { method: 'POST' });
    setLogins([{ ...r, name: b.name, plan: b.plan || undefined }]);
  });

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1>Test businesses</h1>
          <p>Four businesses, one on each plan, for testing the live platform. New ones start hidden from customers. Show them while you test, then hide them again.</p>
        </div>
        {rows.length < 4 && !loading && (
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy === 'seed'} onClick={seed}>
            <i className="fa-solid fa-seedling" /> {busy === 'seed' ? 'Creating…' : rows.length ? 'Create the missing ones' : 'Create test businesses'}
          </button>
        )}
      </header>

      {error && <div className={`${s.alert} ${s.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> {error}</div>}

      {logins.length > 0 && (
        <div className={`${s.alert} ${s.alertOk}`} role="status" style={{ display: 'block' }}>
          <strong><i className="fa-solid fa-key" /> Owner logins</strong>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
            {logins.map((l) => (
              <li key={l.email}><b>{l.name || l.email}</b>{l.plan ? ` (${planName(l.plan)})` : ''}: <code>{l.email}</code> / <code>{l.password}</code></li>
            ))}
          </ul>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ marginTop: 8 }} onClick={() => setLogins([])}>Close</button>
        </div>
      )}

      <section className={s.panel}>
        <div className={s.panelBody}>
          {loading ? (
            [0, 1, 2].map((i) => <div key={i} className={s.skel} style={{ height: 56, marginBottom: 10 }} />)
          ) : rows.length === 0 ? (
            <p style={{ margin: 0, color: '#64748b' }}>No test businesses yet. Create them to get one business on each plan (Starter, Studio, Business and Chain), each with branches, staff, services and an owner login.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className={tb.table}>
                <thead>
                  <tr><th>Business</th><th>Plan</th><th>Branches / staff</th><th>Owner login</th><th>Customers see it</th><th /></tr>
                </thead>
                <tbody>
                  {sorted.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.name}</strong><br /><a href={`/b/${b.slug}`} target="_blank" rel="noreferrer" style={{ fontSize: '0.8rem' }}>/b/{b.slug}</a></td>
                      <td>{planName(b.plan)}</td>
                      <td>{b.branches} / {b.staff}</td>
                      <td><code style={{ fontSize: '0.78rem' }}>{b.ownerEmail || '—'}</code><br /><code style={{ fontSize: '0.78rem' }}>{b.password}</code></td>
                      <td>
                        <button type="button" role="switch" aria-checked={b.visible} disabled={busy === `v${b.id}`} onClick={() => toggle(b)}
                          className={`${s.btn} ${b.visible ? s.btnPrimary : s.btnGhost}`}>
                          <i className={`fa-solid ${b.visible ? 'fa-eye' : 'fa-eye-slash'}`} /> {b.visible ? 'Visible' : 'Hidden'}
                        </button>
                      </td>
                      <td>
                        <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={busy === `p${b.id}`} onClick={() => reset(b)}>
                          <i className="fa-solid fa-key" /> Reset password
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
