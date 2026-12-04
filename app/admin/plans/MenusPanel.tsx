'use client';

import { useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import s from '@/components/workspace/tools.module.css';
import p from './plans.module.css';
import type { AdminPlan, PlanFeature } from './page';

export type PlanMenu = {
  key: string;
  audience: 'BUSINESS' | 'PROVIDER';
  group: string;
  label: string;
  sortOrder: number;
  featureCode: string | null;
  whenLocked: 'LOCK' | 'HIDE';
  apiPaths: string | null;
  alwaysOpen: boolean;
};

type Rule = { featureCode: string; whenLocked: 'LOCK' | 'HIDE' };

/**
 * Super admin: which feature each owner menu needs. Everything here is editable; the page behind a menu and the
 * server addresses it uses are locked together, and each row shows the plans that open it.
 */
export default function MenusPanel({ menus, features, plans, onSaved, onError }: {
  menus: PlanMenu[];
  features: PlanFeature[];
  plans: AdminPlan[];
  onSaved: (data: { plans: AdminPlan[]; features: PlanFeature[]; menus: PlanMenu[] }, changed: number) => void;
  onError: (message: string) => void;
}) {
  const [audience, setAudience] = useState<'BUSINESS' | 'PROVIDER'>('BUSINESS');
  const [edits, setEdits] = useState<Record<string, Rule>>({});
  const [saving, setSaving] = useState(false);

  const switches = features.filter((f) => f.kind === 'FEATURE');
  const rule = (m: PlanMenu): Rule => edits[m.key] ?? { featureCode: m.featureCode || '', whenLocked: m.whenLocked };
  const changed = Object.entries(edits).filter(([key, r]) => {
    const m = menus.find((x) => x.key === key);
    return m && ((m.featureCode || '') !== r.featureCode || m.whenLocked !== r.whenLocked);
  });

  const groups = useMemo(() => {
    const out: { group: string; rows: PlanMenu[] }[] = [];
    for (const m of menus.filter((x) => x.audience === audience)) {
      const g = out.find((x) => x.group === m.group);
      if (g) g.rows.push(m);
      else out.push({ group: m.group, rows: [m] });
    }
    return out;
  }, [menus, audience]);

  async function save() {
    setSaving(true);
    try {
      const body = changed.map(([key, r]) => ({ key, featureCode: r.featureCode || null, whenLocked: r.whenLocked }));
      const data = await apiFetch<{ plans: AdminPlan[]; features: PlanFeature[]; menus: PlanMenu[] }>('/api/admin/plans/menus', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      setEdits({});
      onSaved(data, body.length);
    } catch (e) {
      onError((e as { message?: string })?.message || 'Could not save the menus.');
    } finally {
      setSaving(false);
    }
  }

  const activePlans = plans.filter((x) => x.active);

  return (
    <section className={s.panel} id="menus">
      <div className={s.panelHead}>
        <div className={s.panelHeadText}>
          <h2>Menus &amp; pages</h2>
          <p>
            Choose the feature each owner menu needs. Without it, the menu shows a lock (or is hidden), and its page and
            the data behind it are blocked too. &ldquo;Open on every plan&rdquo; means no plan check at all.
          </p>
        </div>
        <div className={s.tabs} role="tablist" aria-label="Owner type">
          <button type="button" role="tab" aria-selected={audience === 'BUSINESS'} className={audience === 'BUSINESS' ? s.tabOn : ''} onClick={() => setAudience('BUSINESS')}>Businesses</button>
          <button type="button" role="tab" aria-selected={audience === 'PROVIDER'} className={audience === 'PROVIDER' ? s.tabOn : ''} onClick={() => setAudience('PROVIDER')}>Solo providers</button>
        </div>
      </div>
      <div className={p.tableWrap}>
        <table className={p.table}>
          <thead>
            <tr>
              <th>Menu</th>
              <th>Needs feature</th>
              <th>Without it</th>
              {activePlans.map((pl) => <th key={pl.id}>{pl.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => [
              <tr key={`g-${g.group}`} className={p.groupRow}><th colSpan={3 + activePlans.length}>{g.group}</th></tr>,
              ...g.rows.map((m) => {
                const r = rule(m);
                const isChanged = edits[m.key] && ((m.featureCode || '') !== r.featureCode || m.whenLocked !== r.whenLocked);
                return (
                  <tr key={m.key} className={isChanged ? p.cellChanged : ''}>
                    <th scope="row">
                      <span className={p.menuName}>{m.label}</span>
                      <small className={p.menuPath}>{m.key}</small>
                      {m.apiPaths && <small className={p.menuPath} title={m.apiPaths}>Also blocks: {m.apiPaths.split(',').length} server address{m.apiPaths.split(',').length === 1 ? '' : 'es'}</small>}
                    </th>
                    <td>
                      {m.alwaysOpen ? (
                        <span className={p.alwaysOpen} title="Owners need this to reach their plan and support">Always open</span>
                      ) : (
                        <select className={p.menuSelect} value={r.featureCode} aria-label={`Feature needed for ${m.label}`}
                          onChange={(e) => setEdits({ ...edits, [m.key]: { ...r, featureCode: e.target.value } })}>
                          <option value="">Open on every plan</option>
                          {switches.map((f) => <option key={f.code} value={f.code}>{f.label}{f.visible ? '' : ' (hidden)'}</option>)}
                        </select>
                      )}
                    </td>
                    <td>
                      {!m.alwaysOpen && r.featureCode ? (
                        <select className={p.menuSelect} value={r.whenLocked} aria-label={`When ${m.label} is not on the plan`}
                          onChange={(e) => setEdits({ ...edits, [m.key]: { ...r, whenLocked: e.target.value as 'LOCK' | 'HIDE' } })}>
                          <option value="LOCK">Show with lock</option>
                          <option value="HIDE">Hide</option>
                        </select>
                      ) : <span className={p.dim}>—</span>}
                    </td>
                    {activePlans.map((pl) => {
                      const open = !r.featureCode || pl.values[r.featureCode] === true;
                      return (
                        <td key={pl.id} title={open ? `${pl.name} opens ${m.label}` : `${pl.name} does not open ${m.label}`}>
                          {open ? <i className={`fa-solid fa-check ${p.yes}`} /> : r.whenLocked === 'HIDE' ? <i className={`fa-solid fa-eye-slash ${p.no}`} /> : <i className={`fa-solid fa-lock ${p.no}`} />}
                        </td>
                      );
                    })}
                  </tr>
                );
              }),
            ])}
          </tbody>
        </table>
      </div>
      <div className={`${s.panelFoot} ${p.saveBar}`}>
        <span>{changed.length === 0 ? 'No unsaved menu changes.' : `${changed.length} unsaved menu ${changed.length === 1 ? 'change' : 'changes'}`}</span>
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={changed.length === 0 || saving} onClick={() => setEdits({})}>Undo</button>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={changed.length === 0 || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save menus'}
          </button>
        </div>
      </div>
    </section>
  );
}
