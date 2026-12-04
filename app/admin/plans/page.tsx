'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import Modal from '@/components/Modal';
import s from '@/components/workspace/tools.module.css';
import p from './plans.module.css';
import MenusPanel, { type PlanMenu } from './MenusPanel';

export interface PlanFeature {
  code: string;
  label: string;
  kind: 'LIMIT' | 'FEATURE';
  unit: string | null;
  description: string | null;
  sortOrder: number;
  visible: boolean;
  /** True when a menu needs it or the code checks it; otherwise it only shows on the plans. */
  enforced: boolean;
  /** Menus this feature opens (Admin → Menus & pages). */
  menus?: string[];
  /** Checks built into the app for this feature. */
  checks?: string[];
}

export interface AdminPlan {
  id: number;
  code: string;
  name: string;
  description: string | null;
  price: number;
  yearlyPrice: number | null;
  currency: string;
  active: boolean;
  highlight: boolean;
  sortOrder: number;
  subscribers: number;
  values: Record<string, number | boolean>;
}

type Grid = Record<string, Record<string, number | boolean>>;
type PlanForm = { id?: number; code: string; name: string; description: string; price: string; yearlyPrice: string; sortOrder: string; active: boolean; highlight: boolean };
type FeatureForm = { code: string; label: string; kind: 'LIMIT' | 'FEATURE'; unit: string; description: string; sortOrder: string; visible: boolean; isNew: boolean };

const pkr = (n: number | null | undefined) => (n == null ? '—' : `PKR ${Number(n).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`);
const errText = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [features, setFeatures] = useState<PlanFeature[]>([]);
  const [menus, setMenus] = useState<PlanMenu[]>([]);
  const [grid, setGrid] = useState<Grid>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [planForm, setPlanForm] = useState<PlanForm | null>(null);
  const [featureForm, setFeatureForm] = useState<FeatureForm | null>(null);

  const apply = useCallback((data: { plans: AdminPlan[]; features?: PlanFeature[]; menus?: PlanMenu[] }) => {
    setPlans(data.plans);
    if (data.features) setFeatures(data.features);
    if (data.menus) setMenus(data.menus);
    const g: Grid = {};
    for (const pl of data.plans) g[pl.code] = { ...pl.values };
    setGrid(g);
  }, []);

  const load = useCallback(async () => {
    try {
      apply(await apiFetch('/api/admin/plans'));
      setError(null);
    } catch (e) {
      setError(errText(e, 'Could not load plans.'));
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
  }, [load]);

  // Cells changed since the last save: {planCode: {featureCode: value}}
  const changes = useMemo(() => {
    const out: Grid = {};
    for (const pl of plans) {
      for (const [code, v] of Object.entries(grid[pl.code] || {})) {
        if (pl.values[code] !== v) (out[pl.code] ||= {})[code] = v;
      }
    }
    return out;
  }, [grid, plans]);
  const changeCount = Object.values(changes).reduce((n, row) => n + Object.keys(row).length, 0);

  const shownFeatures = features.filter((f) => showHidden || f.visible);

  function setCell(plan: string, feature: string, value: number | boolean) {
    setGrid((g) => ({ ...g, [plan]: { ...g[plan], [feature]: value } }));
  }

  async function saveGrid() {
    setSaving(true);
    try {
      const r = await apiFetch<{ plans: AdminPlan[] }>('/api/admin/plans/values', { method: 'PUT', body: JSON.stringify(changes) });
      apply(r);
      setNotice(`Saved ${changeCount} ${changeCount === 1 ? 'change' : 'changes'}. Businesses see them straight away.`);
      setError(null);
    } catch (e) {
      setError(errText(e, 'Could not save the plan values.'));
    } finally {
      setSaving(false);
    }
  }

  async function savePlan() {
    if (!planForm) return;
    setSaving(true);
    const body = {
      code: planForm.code,
      name: planForm.name,
      description: planForm.description,
      price: planForm.price || '0',
      yearlyPrice: planForm.yearlyPrice,
      sortOrder: Number(planForm.sortOrder || 100),
      active: planForm.active,
      highlight: planForm.highlight,
    };
    try {
      if (planForm.id) await apiFetch(`/api/admin/plans/${planForm.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await apiFetch('/api/admin/plans', { method: 'POST', body: JSON.stringify(body) });
      setNotice(planForm.id ? `${planForm.name} saved.` : `${planForm.name} created. Every feature starts off: set its values in the table below.`);
      setPlanForm(null);
      await load();
    } catch (e) {
      setError(errText(e, 'Could not save the plan.'));
    } finally {
      setSaving(false);
    }
  }

  async function deletePlan(pl: AdminPlan) {
    if (!window.confirm(`Delete the ${pl.name} plan? This can't be undone.`)) return;
    try {
      await apiFetch(`/api/admin/plans/${pl.id}`, { method: 'DELETE' });
      setNotice(`${pl.name} deleted.`);
      setPlanForm(null);
      await load();
    } catch (e) {
      setError(errText(e, 'Could not delete the plan.'));
    }
  }

  async function saveFeature() {
    if (!featureForm) return;
    setSaving(true);
    const body = {
      code: featureForm.code,
      label: featureForm.label,
      kind: featureForm.kind,
      unit: featureForm.unit,
      description: featureForm.description,
      sortOrder: Number(featureForm.sortOrder || 500),
      visible: featureForm.visible,
    };
    try {
      if (featureForm.isNew) await apiFetch('/api/admin/plans/features', { method: 'POST', body: JSON.stringify(body) });
      else await apiFetch(`/api/admin/plans/features/${featureForm.code}`, { method: 'PUT', body: JSON.stringify(body) });
      setNotice(featureForm.isNew ? `${featureForm.label} added, switched off on every plan.` : `${featureForm.label} saved.`);
      setFeatureForm(null);
      await load();
    } catch (e) {
      setError(errText(e, 'Could not save the feature.'));
    } finally {
      setSaving(false);
    }
  }

  async function deleteFeature(f: FeatureForm) {
    if (!window.confirm(`Delete "${f.label}" from every plan?`)) return;
    try {
      await apiFetch(`/api/admin/plans/features/${f.code}`, { method: 'DELETE' });
      setNotice(`${f.label} deleted.`);
      setFeatureForm(null);
      await load();
    } catch (e) {
      setError(errText(e, 'Could not delete the feature.'));
    }
  }

  const openPlan = (pl?: AdminPlan) =>
    setPlanForm(pl
      ? { id: pl.id, code: pl.code, name: pl.name, description: pl.description || '', price: String(Number(pl.price)), yearlyPrice: pl.yearlyPrice == null ? '' : String(Number(pl.yearlyPrice)), sortOrder: String(pl.sortOrder), active: pl.active, highlight: pl.highlight }
      : { code: '', name: '', description: '', price: '', yearlyPrice: '', sortOrder: String((plans.at(-1)?.sortOrder ?? 40) + 10), active: true, highlight: false });

  const openFeature = (f?: PlanFeature) =>
    setFeatureForm(f
      ? { code: f.code, label: f.label, kind: f.kind, unit: f.unit || '', description: f.description || '', sortOrder: String(f.sortOrder), visible: f.visible, isNew: false }
      : { code: '', label: '', kind: 'FEATURE', unit: '', description: '', sortOrder: String((features.filter((x) => x.visible).at(-1)?.sortOrder ?? 130) + 10), visible: true, isNew: true });

  const editingEnforced = featureForm && !featureForm.isNew && features.find((f) => f.code === featureForm.code)?.enforced;

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1>Plans &amp; limits</h1>
          <p>
            Prices, what each plan includes, and the limits businesses hit. Changes apply to every business on that plan
            immediately. To change one business only, open it in Businesses.
          </p>
        </div>
        <div className={s.headActions}>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => openPlan()}>
            <i className="fa-solid fa-plus" /> New plan
          </button>
        </div>
      </header>

      {error && <div className={`${s.alert} ${s.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> {error}</div>}
      {notice && <div className={`${s.alert} ${s.alertOk}`} role="status"><i className="fa-solid fa-circle-check" /> {notice}</div>}

      {loading ? (
        <div className={s.panel}><div className={s.panelBody}>{[0, 1, 2].map((i) => <div key={i} className={s.skel} style={{ height: 60 }} />)}</div></div>
      ) : (
        <>
          {/* ---------------- plan cards */}
          <div className={p.cards}>
            {plans.map((pl) => (
              <article key={pl.id} className={`${p.card} ${pl.highlight ? p.cardHighlight : ''} ${pl.active ? '' : p.cardHidden}`}>
                <div className={p.cardTop}>
                  <strong>{pl.name}</strong>
                  <span className={p.code}>{pl.code}</span>
                </div>
                <div className={p.price}>
                  {Number(pl.price) === 0 ? 'Free' : pkr(pl.price)}
                  {Number(pl.price) > 0 && <small>/ month</small>}
                </div>
                <div className={p.yearly}>{pl.yearlyPrice != null && Number(pl.price) > 0 ? `${pkr(pl.yearlyPrice)} / year` : ' '}</div>
                <p className={p.desc}>{pl.description || 'No description yet.'}</p>
                <div className={p.badges}>
                  {pl.highlight && <span className={`${s.chip} ${s.chipBlue}`}>Most popular</span>}
                  {!pl.active && <span className={`${s.chip} ${s.chipSlate}`}>Hidden</span>}
                  <span className={`${s.chip} ${s.chipGreen}`}>{pl.subscribers} {pl.subscribers === 1 ? 'business' : 'businesses'}</span>
                </div>
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => openPlan(pl)}>
                  <i className="fa-solid fa-pen" /> Edit plan
                </button>
              </article>
            ))}
          </div>

          {/* ---------------- plan × feature grid */}
          <section className={s.panel}>
            <div className={s.panelHead}>
              <div className={s.panelHeadText}>
                <h2>What each plan includes</h2>
                <p>Numbers are limits (Unlimited = no limit); switches turn a feature on or off.</p>
              </div>
              <div className={s.btnRow}>
                <label className={p.toggleLabel}>
                  <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Show hidden features
                </label>
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => openFeature()}>
                  <i className="fa-solid fa-plus" /> Add feature
                </button>
              </div>
            </div>
            <div className={p.tableWrap}>
              <table className={p.table}>
                <thead>
                  <tr>
                    <th>Feature</th>
                    {plans.map((pl) => <th key={pl.id} className={pl.active ? '' : p.colHidden}>{pl.name}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {shownFeatures.map((f) => (
                    <tr key={f.code} className={f.visible ? '' : p.rowHidden}>
                      <th scope="row">
                        <button type="button" className={p.featureName} onClick={() => openFeature(f)} title="Edit feature">
                          {f.label}
                          {!f.enforced && <span className={p.displayOnly} title="No menu needs it and the app doesn't check it: it only shows on the plans">Display only</span>}
                          {!f.visible && <span className={p.displayOnly}>Hidden</span>}
                        </button>
                        {f.description && <small>{f.description}</small>}
                        {(f.menus?.length || f.checks?.length) ? (
                          <div className={p.controls}>
                            {f.menus?.map((m) => <span key={m} className={p.menuChip} title="Opens this menu and its page"><i className="fa-solid fa-bars" /> {m}</span>)}
                            {f.checks?.map((c) => <span key={c} className={p.checkChip} title="Checked inside the app"><i className="fa-solid fa-shield-halved" /> {c}</span>)}
                          </div>
                        ) : null}
                      </th>
                      {plans.map((pl) => {
                        const v = grid[pl.code]?.[f.code];
                        const changed = changes[pl.code]?.[f.code] !== undefined;
                        return (
                          <td key={pl.id} className={changed ? p.cellChanged : ''}>
                            {f.kind === 'LIMIT' ? (
                              <LimitCell
                                value={typeof v === 'number' ? v : 0}
                                unit={f.unit}
                                onChange={(n) => setCell(pl.code, f.code, n)}
                                label={`${f.label} on ${pl.name}`}
                              />
                            ) : (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={v === true}
                                aria-label={`${f.label} on ${pl.name}`}
                                className={`${p.switch} ${v === true ? p.switchOn : ''}`}
                                onClick={() => setCell(pl.code, f.code, v !== true)}
                              >
                                <span />
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={`${s.panelFoot} ${p.saveBar}`}>
              <span>{changeCount === 0 ? 'No unsaved changes.' : `${changeCount} unsaved ${changeCount === 1 ? 'change' : 'changes'}`}</span>
              <div className={s.btnRow}>
                <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={changeCount === 0 || saving} onClick={() => apply({ plans })}>
                  Undo
                </button>
                <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={changeCount === 0 || saving} onClick={saveGrid}>
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {!loading && (
        <MenusPanel
          menus={menus}
          features={features}
          plans={plans}
          onSaved={(data, n) => {
            apply(data);
            setNotice(`Saved ${n} menu ${n === 1 ? 'change' : 'changes'}. Owners see them the next time a page loads.`);
            setError(null);
          }}
          onError={setError}
        />
      )}

      {/* ---------------- plan form */}
      <Modal
        open={!!planForm}
        title={planForm?.id ? `Edit ${planForm.name || 'plan'}` : 'New plan'}
        onClose={() => setPlanForm(null)}
        footer={
          <div className={s.btnRow} style={{ width: '100%' }}>
            {planForm?.id && plans.find((x) => x.id === planForm.id)?.code !== 'STARTER' && (
              <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ marginRight: 'auto', color: '#b91c1c' }}
                onClick={() => { const pl = plans.find((x) => x.id === planForm.id); if (pl) void deletePlan(pl); }}>
                Delete
              </button>
            )}
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setPlanForm(null)}>Cancel</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={saving || !planForm?.name.trim() || (!planForm?.id && !planForm?.code.trim())} onClick={savePlan}>
              {saving ? 'Saving…' : 'Save plan'}
            </button>
          </div>
        }
      >
        {planForm && (
          <div className={s.fieldGrid}>
            <label className={s.field}>
              <span className={s.label}>Name</span>
              <input className={s.input} value={planForm.name} maxLength={120} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder="e.g. Studio" />
            </label>
            <label className={s.field}>
              <span className={s.label}>Code</span>
              <input className={s.input} value={planForm.code} disabled={!!planForm.id} maxLength={40}
                onChange={(e) => setPlanForm({ ...planForm, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="e.g. PRO" />
              <span className={s.hint}>{planForm.id ? 'Codes never change (invoices and the payment gateway use them).' : 'Letters, numbers and _ only. Can\'t be changed later.'}</span>
            </label>
            <label className={s.field}>
              <span className={s.label}>Monthly price (PKR)</span>
              <input className={s.input} type="number" min={0} step={1} value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })} placeholder="0 = free" />
            </label>
            <label className={s.field}>
              <span className={s.label}>Yearly price (PKR)</span>
              <input className={s.input} type="number" min={0} step={1} value={planForm.yearlyPrice} onChange={(e) => setPlanForm({ ...planForm, yearlyPrice: e.target.value })} placeholder="Leave empty for no yearly option" />
              <span className={s.hint}>
                {Number(planForm.price) > 0 && Number(planForm.yearlyPrice) > 0
                  ? `${Math.round((1 - Number(planForm.yearlyPrice) / (Number(planForm.price) * 12)) * 100)}% less than 12 monthly payments.`
                  : 'Shown on the pricing page; checkout is monthly for now.'}
              </span>
            </label>
            <label className={`${s.field} ${s.fieldFull}`}>
              <span className={s.label}>Short description</span>
              <textarea className={s.textarea} rows={2} maxLength={300} value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} placeholder="Who the plan is for, in one line." />
            </label>
            <label className={s.field}>
              <span className={s.label}>Order on the pricing page</span>
              <input className={s.input} type="number" value={planForm.sortOrder} onChange={(e) => setPlanForm({ ...planForm, sortOrder: e.target.value })} />
              <span className={s.hint}>Lower numbers show first.</span>
            </label>
            <div className={s.field}>
              <span className={s.label}>Options</span>
              <label className={p.toggleLabel}>
                <input type="checkbox" checked={planForm.highlight} onChange={(e) => setPlanForm({ ...planForm, highlight: e.target.checked })} /> &ldquo;Most popular&rdquo; badge
              </label>
              <label className={p.toggleLabel}>
                <input type="checkbox" checked={planForm.active} onChange={(e) => setPlanForm({ ...planForm, active: e.target.checked })} /> Offered to businesses
              </label>
              <span className={s.hint}>Hiding a plan stops new sign-ups; businesses already on it keep it.</span>
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- feature form */}
      <Modal
        open={!!featureForm}
        title={featureForm?.isNew ? 'Add feature' : `Edit ${featureForm?.label || 'feature'}`}
        onClose={() => setFeatureForm(null)}
        footer={
          <div className={s.btnRow} style={{ width: '100%' }}>
            {featureForm && !featureForm.isNew && !editingEnforced && (
              <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ marginRight: 'auto', color: '#b91c1c' }} onClick={() => void deleteFeature(featureForm)}>
                Delete
              </button>
            )}
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setFeatureForm(null)}>Cancel</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={saving || !featureForm?.label.trim() || (featureForm?.isNew && !featureForm.code.trim())} onClick={saveFeature}>
              {saving ? 'Saving…' : 'Save feature'}
            </button>
          </div>
        }
      >
        {featureForm && (
          <div className={s.fieldGrid}>
            {featureForm.isNew && (
              <div className={`${s.alert} ${s.fieldFull}`} style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
                <i className="fa-solid fa-circle-info" /> A new feature shows on the plans and pricing page straight away. To make it lock something, choose it
                for a menu under <strong>Menus &amp; pages</strong> below: that menu, its page and its data then need it.
                Until then it&apos;s marked &ldquo;Display only&rdquo;.
              </div>
            )}
            <label className={s.field}>
              <span className={s.label}>Name</span>
              <input className={s.input} value={featureForm.label} maxLength={120} onChange={(e) => setFeatureForm({ ...featureForm, label: e.target.value })} placeholder="e.g. Online store" />
            </label>
            <label className={s.field}>
              <span className={s.label}>Code</span>
              <input className={s.input} value={featureForm.code} disabled={!featureForm.isNew} maxLength={40}
                onChange={(e) => setFeatureForm({ ...featureForm, code: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} placeholder="e.g. online_store" />
            </label>
            <label className={s.field}>
              <span className={s.label}>Type</span>
              <select className={s.select} value={featureForm.kind} disabled={!featureForm.isNew} onChange={(e) => setFeatureForm({ ...featureForm, kind: e.target.value as 'LIMIT' | 'FEATURE' })}>
                <option value="FEATURE">On / off feature</option>
                <option value="LIMIT">Limit (a number)</option>
              </select>
            </label>
            {featureForm.kind === 'LIMIT' && (
              <label className={s.field}>
                <span className={s.label}>Unit</span>
                <input className={s.input} value={featureForm.unit} maxLength={60} onChange={(e) => setFeatureForm({ ...featureForm, unit: e.target.value })} placeholder="e.g. bookings" />
              </label>
            )}
            <label className={`${s.field} ${s.fieldFull}`}>
              <span className={s.label}>Description</span>
              <textarea className={s.textarea} rows={2} maxLength={300} value={featureForm.description} onChange={(e) => setFeatureForm({ ...featureForm, description: e.target.value })} placeholder="What the business gets." />
            </label>
            <label className={s.field}>
              <span className={s.label}>Order</span>
              <input className={s.input} type="number" value={featureForm.sortOrder} onChange={(e) => setFeatureForm({ ...featureForm, sortOrder: e.target.value })} />
            </label>
            <div className={s.field}>
              <span className={s.label}>Visibility</span>
              <label className={p.toggleLabel}>
                <input type="checkbox" checked={featureForm.visible} onChange={(e) => setFeatureForm({ ...featureForm, visible: e.target.checked })} /> Show on plans and the pricing page
              </label>
              {editingEnforced && <span className={s.hint}>Built-in features can be hidden but not deleted.</span>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** A limit cell: a number box, plus an "Unlimited" toggle (stored as -1). */
function LimitCell({ value, unit, onChange, label }: { value: number; unit: string | null; onChange: (n: number) => void; label: string }) {
  const unlimited = value < 0;
  return (
    <div className={p.limit}>
      {unlimited ? (
        <span className={p.unlimited}>Unlimited</span>
      ) : (
        <input
          className={p.limitInput}
          type="number"
          min={0}
          step={1}
          value={value}
          aria-label={label}
          title={unit ? `${value} ${unit}` : undefined}
          onChange={(e) => onChange(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
        />
      )}
      <button
        type="button"
        className={`${p.infBtn} ${unlimited ? p.infOn : ''}`}
        aria-pressed={unlimited}
        aria-label={`${label}: unlimited`}
        title={unlimited ? 'Set a limit' : 'Make unlimited'}
        onClick={() => onChange(unlimited ? 0 : -1)}
      >
        ∞
      </button>
    </div>
  );
}
