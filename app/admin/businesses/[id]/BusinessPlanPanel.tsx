'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import Modal from '@/components/Modal';
import s from '@/components/workspace/tools.module.css';

type Feature = { code: string; label: string; kind: 'LIMIT' | 'FEATURE'; unit: string | null; visible: boolean };
type PlanRow = { code: string; name: string; active: boolean };
type OrgPlan = {
  planCode: string;
  planName: string;
  periodEnd: string | null;
  complimentary?: boolean;
  adminNote?: string | null;
  overrides?: string | null;
  effective: Record<string, number | boolean>;
  usage: Record<string, number>;
};

const USAGE_KEY: Record<string, string> = {
  max_branches: 'branches',
  max_staff: 'staff',
  max_service_areas: 'serviceAreas',
  max_bookings_monthly: 'bookingsThisMonth',
};

const errText = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

/** Super admin: one business's plan, usage, custom limits and complimentary plans. */
export default function BusinessPlanPanel({ businessId }: { businessId: number | string }) {
  const [data, setData] = useState<OrgPlan | null>(null);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editOverrides, setEditOverrides] = useState<Record<string, string> | null>(null);
  const [grant, setGrant] = useState<{ planCode: string; days: string; note: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [org, cat] = await Promise.all([
        apiFetch<OrgPlan>(`/api/admin/plans/businesses/${businessId}`),
        apiFetch<{ features: Feature[]; plans: PlanRow[] }>('/api/admin/plans'),
      ]);
      setData(org);
      setFeatures(cat.features.filter((f) => f.visible));
      setPlans(cat.plans);
      setError(null);
    } catch (e) {
      setError(errText(e, 'Could not load the plan.'));
    }
  }, [businessId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
  }, [load]);

  const overrides: Record<string, number | boolean> = (() => {
    try {
      return data?.overrides ? JSON.parse(data.overrides) : {};
    } catch {
      return {};
    }
  })();

  async function saveOverrides() {
    if (!editOverrides) return;
    setBusy(true);
    const body: Record<string, unknown> = {};
    for (const [code, raw] of Object.entries(editOverrides)) {
      if (raw === '') continue;
      body[code] = raw === 'unlimited' ? -1 : raw === 'on' ? true : raw === 'off' ? false : Number(raw);
    }
    try {
      setData(await apiFetch<OrgPlan>(`/api/admin/plans/businesses/${businessId}/overrides`, { method: 'PUT', body: JSON.stringify(body) }));
      setNotice(Object.keys(body).length ? 'Custom values saved.' : 'Custom values removed: the plan values apply again.');
      setEditOverrides(null);
    } catch (e) {
      setError(errText(e, 'Could not save.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveGrant() {
    if (!grant) return;
    setBusy(true);
    try {
      setData(await apiFetch<OrgPlan>(`/api/admin/plans/businesses/${businessId}/grant`, {
        method: 'POST', body: JSON.stringify({ planCode: grant.planCode, days: Number(grant.days), note: grant.note }),
      }));
      setNotice(`Moved to ${plans.find((p) => p.code === grant.planCode)?.name} for ${grant.days} days at no charge.`);
      setGrant(null);
    } catch (e) {
      setError(errText(e, 'Could not change the plan.'));
    } finally {
      setBusy(false);
    }
  }

  const show = (f: Feature, v: number | boolean | undefined) =>
    f.kind === 'LIMIT' ? (typeof v === 'number' ? (v < 0 ? 'Unlimited' : v.toLocaleString()) : '—') : v === true ? 'Yes' : 'No';

  return (
    <section className={`surface ${s.panel}`} style={{ marginTop: 16 }}>
      <div className={s.panelHead}>
        <div className={s.panelHeadText}>
          <h2>Plan &amp; limits</h2>
          <p>
            {data ? (
              <>
                On <strong>{data.planName}</strong>
                {data.complimentary && ' (complimentary)'}
                {data.periodEnd ? ` until ${new Date(data.periodEnd).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                {data.adminNote ? ` · ${data.adminNote}` : ''}
              </>
            ) : 'Loading…'}
          </p>
        </div>
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} disabled={!data}
            onClick={() => setEditOverrides(Object.fromEntries(features.map((f) => {
              const v = overrides[f.code];
              return [f.code, v === undefined ? '' : typeof v === 'boolean' ? (v ? 'on' : 'off') : v < 0 ? 'unlimited' : String(v)];
            })))}>
            <i className="fa-solid fa-sliders" /> Custom limits
          </button>
          <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnPrimary}`} disabled={!data}
            onClick={() => setGrant({ planCode: 'BUSINESS', days: '14', note: '' })}>
            <i className="fa-solid fa-gift" /> Give a plan
          </button>
        </div>
      </div>
      {error && <div className={`${s.alert} ${s.alertErr}`} role="alert">{error}</div>}
      {notice && <div className={`${s.alert} ${s.alertOk}`} role="status">{notice}</div>}
      {data && (
        <div className={s.panelBody}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.86rem' }}>
            <tbody>
              {features.map((f) => {
                const used = USAGE_KEY[f.code] ? data.usage[USAGE_KEY[f.code]] : undefined;
                const custom = overrides[f.code] !== undefined;
                return (
                  <tr key={f.code} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px 0' }}>{f.label}</td>
                    <td style={{ padding: '8px 0', textAlign: 'right' }}>
                      {used !== undefined && <span style={{ color: '#64748b' }}>{used.toLocaleString()} used / </span>}
                      <strong>{show(f, data.effective[f.code])}</strong>
                      {custom && <span className={`${s.chip} ${s.chipAmber}`} style={{ marginLeft: 8 }}>Custom</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editOverrides} title="Custom limits for this business" onClose={() => setEditOverrides(null)}
        footer={
          <div className={s.btnRow}>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setEditOverrides(null)}>Cancel</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy} onClick={saveOverrides}>Save</button>
          </div>
        }>
        <p className={s.hint} style={{ marginTop: 0 }}>Leave a value on &ldquo;Plan value&rdquo; to use the plan. Custom values stay when the plan changes.</p>
        <div className={s.fieldGrid}>
          {editOverrides && features.map((f) => (
            <label key={f.code} className={s.field}>
              <span className={s.label}>{f.label}</span>
              {f.kind === 'FEATURE' ? (
                <select className={s.select} value={editOverrides[f.code]} onChange={(e) => setEditOverrides({ ...editOverrides, [f.code]: e.target.value })}>
                  <option value="">Plan value ({show(f, data?.effective[f.code])})</option>
                  <option value="on">On</option>
                  <option value="off">Off</option>
                </select>
              ) : (
                <input className={s.input} list="limit-presets" value={editOverrides[f.code]} placeholder={`Plan value (${show(f, data?.effective[f.code])})`}
                  onChange={(e) => setEditOverrides({ ...editOverrides, [f.code]: e.target.value.replace(/[^0-9a-z]/gi, '').toLowerCase() })} />
              )}
            </label>
          ))}
        </div>
        <datalist id="limit-presets"><option value="unlimited" /></datalist>
      </Modal>

      <Modal open={!!grant} title="Give this business a plan" onClose={() => setGrant(null)}
        footer={
          <div className={s.btnRow}>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setGrant(null)}>Cancel</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy || !grant?.days || Number(grant.days) < 1} onClick={saveGrant}>Give plan</button>
          </div>
        }>
        {grant && (
          <div className={s.fieldGrid}>
            <label className={s.field}>
              <span className={s.label}>Plan</span>
              <select className={s.select} value={grant.planCode} onChange={(e) => setGrant({ ...grant, planCode: e.target.value })}>
                {plans.filter((p) => p.code !== 'STARTER').map((p) => <option key={p.code} value={p.code}>{p.name}{p.active ? '' : ' (hidden)'}</option>)}
              </select>
            </label>
            <label className={s.field}>
              <span className={s.label}>For how many days</span>
              <input className={s.input} type="number" min={1} max={730} value={grant.days} onChange={(e) => setGrant({ ...grant, days: e.target.value })} />
            </label>
            <label className={`${s.field} ${s.fieldFull}`}>
              <span className={s.label}>Note (optional)</span>
              <input className={s.input} maxLength={300} value={grant.note} placeholder="e.g. Launch partner, 1 month free" onChange={(e) => setGrant({ ...grant, note: e.target.value })} />
              <span className={s.hint}>No invoice is raised. When the days are up the business moves to Starter and is told by notification.</span>
            </label>
          </div>
        )}
      </Modal>
    </section>
  );
}
