'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import HelpTip from '@/components/help/HelpTip';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { apiFetch, openAuthedFile } from '@/lib/api';
import { useOwnerPlan } from '@/lib/owner-plan-context';
import { USAGE_OF } from '@/lib/plan';
import { INVOICE_STATUS, billNumber, dateLabel, money, type BillingOverview, type Invoice } from '@/lib/payments';
import Modal from '@/components/Modal';
import PlanPayModal, { type PlanPayment } from '../PlanPayModal';
import t from '../tools.module.css';
import s from './subscription.module.css';
import FrozenItemsPanel from './FrozenItemsPanel';

type Feature = { code: string; label: string; kind: 'LIMIT' | 'FEATURE'; unit: string | null; description: string | null };
type CatalogPlan = { code: string; entitlements: Record<string, number | boolean> };
type BillPlan = BillingOverview['plans'][number];
type Period = 'month' | 'year';

const MONTH_TERMS = [1, 3, 6];
const TONE = { amber: t.chipAmber, blue: t.chipBlue, green: t.chipGreen, slate: t.chipSlate } as const;

const errText = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;
const n = (v: unknown) => Number(v || 0);
const hasYearly = (p: BillPlan) => n(p.price) > 0 && n(p.yearlyPrice) > 0;
/** Same rule as the server (SubscriptionBillingService.termAmount): 12 months = yearly price when set. */
const termAmount = (p: BillPlan, months: number) => (months === 12 && hasYearly(p) ? n(p.yearlyPrice) : n(p.price) * months);
const shortDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const daysUntil = (v?: string | null) => {
  if (!v) return null;
  const end = new Date(v);
  end.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - today.getTime()) / 86400000);
};
const valueLabel = (f: Feature, v: number | boolean | undefined) =>
  f.kind === 'FEATURE' ? null : typeof v !== 'number' ? '—' : v < 0 ? 'Unlimited' : v.toLocaleString();

/**
 * The owner's Subscription page: where they stand, what needs doing, and how to change plan.
 * Plans, prices and features all come from Admin → Plans & limits.
 */
export default function SubscriptionCenter() {
  const pathname = usePathname();
  const base = pathname.startsWith('/provider') ? '/provider' : '/business';
  const { plan: ownerPlan, refresh: refreshOwnerPlan } = useOwnerPlan();

  const [data, setData] = useState<BillingOverview | null>(null);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [values, setValues] = useState<Record<string, Record<string, number | boolean>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [period, setPeriod] = useState<Period>('month');
  const [showCompare, setShowCompare] = useState(false);
  const [checkout, setCheckout] = useState<{ plan: BillPlan; months: number } | null>(null);
  const [downgrade, setDowngrade] = useState<BillPlan | null>(null);
  const [paying, setPaying] = useState<PlanPayment | null>(null);

  const load = useCallback(async () => {
    try {
      const [overview, catalogue] = await Promise.all([
        apiFetch<BillingOverview>('/api/workspace/billing'),
        apiFetch<{ plans: CatalogPlan[]; features: Feature[] }>('/api/business/plans').catch(() => null),
      ]);
      setData(overview);
      if (catalogue) {
        setFeatures(catalogue.features);
        setValues(Object.fromEntries(catalogue.plans.map((p) => [p.code, p.entitlements || {}])));
      }
      setError(null);
    } catch (e) {
      setError(errText(e, 'Could not load your subscription.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const reloadAll = useCallback(async () => {
    await load();
    await refreshOwnerPlan();
  }, [load, refreshOwnerPlan]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
  }, [load]);

  // Back from the card checkout: explain, and refresh until the gateway's confirmation lands.
  useEffect(() => {
    const url = new URL(window.location.href);
    const card = url.searchParams.get('card');
    if (!card) return;
    url.searchParams.delete('card');
    window.history.replaceState(null, '', url.toString());
    if (card === 'cancelled') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off message from the redirect
      setNotice('Card payment was cancelled. Nothing was charged.');
      return;
    }
    setNotice('Card approved. Your plan switches on as soon as the payment is confirmed, usually within a minute.');
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      void reloadAll();
      if (tries >= 12) window.clearInterval(timer);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [reloadAll]);

  const plans = useMemo(() => data?.plans || [], [data]);
  const currentCode = data?.plan.planCode || 'STARTER';
  const currentIndex = Math.max(0, plans.findIndex((p) => p.code === currentCode));
  const current = plans[currentIndex];
  const sub = data?.subscription;
  const open = data?.invoices.find((i) => i.status === 'ISSUED' || i.status === 'PAYMENT_SUBMITTED') || null;
  const paidInvoices = (data?.invoices || []).filter((i) => i.status === 'PAID').slice(0, 3);
  const anyYearly = plans.some(hasYearly);
  const bestSaving = Math.max(0, ...plans.filter(hasYearly).map((p) => Math.round((1 - n(p.yearlyPrice) / (n(p.price) * 12)) * 100)));
  const cardActive = !!sub?.autoRenew && sub.safepayStatus === 'ACTIVE';
  const cardFailed = !!sub?.autoRenew && sub.safepayStatus === 'UNPAID';

  // ---------------------------------------------------------------- status of the current plan
  const left = daysUntil(sub?.currentPeriodEnd);
  const grace = ownerPlan?.graceDays ?? 7;
  const paid = n(current?.price) > 0;
  type Status = { label: string; tone: string; line: string };
  const provisional = open?.status === 'PAYMENT_SUBMITTED' && open.provisionalState === 'ACTIVE' && open.planCode === currentCode;
  const status: Status = provisional
    ? { label: 'Confirming payment', tone: s.toneBlue, line: `On while we check your payment${open!.provisionalUntil ? ` (until ${shortDate(open!.provisionalUntil)})` : ''}. Once confirmed it runs ${open!.months} full ${open!.months === 1 ? 'month' : 'months'} from that day; if it can't be confirmed, the plan switches off.` }
    : !paid
    ? { label: 'Free', tone: s.toneSlate, line: 'Free forever. Upgrade any time; nothing you set up is lost.' }
    : sub?.complimentary
      ? { label: 'Complimentary', tone: s.toneViolet, line: sub.currentPeriodEnd ? `Free from Duemet until ${shortDate(sub.currentPeriodEnd)}. Then you move to Starter unless you choose a plan.` : 'Free from Duemet.' }
      : cardFailed
        ? { label: 'Card declined', tone: s.toneRose, line: 'Your card could not be charged. Update it to keep your plan.' }
        : cardActive
          ? { label: 'Auto-renews', tone: s.toneGreen, line: sub?.currentPeriodEnd ? `Renews on your card on ${shortDate(sub.currentPeriodEnd)}.` : 'Renews monthly on your card.' }
          : left != null && left < 0
            ? { label: 'Payment overdue', tone: s.toneRose, line: `Ended ${shortDate(sub?.currentPeriodEnd)}. Pay by ${shortDate(new Date(new Date(sub!.currentPeriodEnd!).getTime() + grace * 86400000).toISOString())} to keep it; after that you move to Starter. Nothing is deleted.` }
            : left != null && left <= 3
              ? { label: left === 0 ? 'Ends today' : `Ends in ${left} ${left === 1 ? 'day' : 'days'}`, tone: s.toneAmber, line: `Paid until ${shortDate(sub?.currentPeriodEnd)}. Renew now to avoid a break.` }
              : { label: 'Active', tone: s.toneGreen, line: sub?.currentPeriodEnd ? `Paid until ${shortDate(sub.currentPeriodEnd)}.` : 'Active, with no end date set.' };

  // ---------------------------------------------------------------- actions
  async function payWithCard(code: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch<{ checkoutUrl: string }>('/api/workspace/billing/card/checkout', {
        method: 'POST',
        body: JSON.stringify({ planCode: code, returnPath: window.location.pathname }),
      });
      window.location.assign(r.checkoutUrl);
    } catch (e) {
      setError(errText(e, 'Could not start the card payment.'));
      setBusy(false);
    }
  }

  async function stopAutoRenew() {
    if (!window.confirm('Turn off automatic renewal? Your plan stays on until the end of the period you paid for.')) return;
    setBusy(true);
    try {
      await apiFetch('/api/workspace/billing/card/stop', { method: 'POST' });
      setNotice('Automatic renewal is off. Your plan stays on until the end of the paid period.');
      await reloadAll();
    } catch (e) {
      setError(errText(e, 'Could not turn off automatic renewal.'));
    } finally {
      setBusy(false);
    }
  }

  async function moveToFree(p: BillPlan) {
    setBusy(true);
    try {
      await apiFetch('/api/workspace/billing/invoices', { method: 'POST', body: JSON.stringify({ planCode: p.code, months: 1 }) });
      setDowngrade(null);
      setNotice(`You're now on ${p.name}. Paid features are off; everything you set up is kept.`);
      await reloadAll();
    } catch (e) {
      setError(errText(e, 'Could not change your plan.'));
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest(inv: Invoice) {
    setBusy(true);
    try {
      await apiFetch(`/api/workspace/billing/invoices/${inv.id}/cancel`, { method: 'POST' });
      setNotice(`Payment request ${billNumber(inv)} cancelled.`);
      await reloadAll();
    } catch (e) {
      setError(errText(e, 'Could not cancel the request.'));
    } finally {
      setBusy(false);
    }
  }

  function choose(p: BillPlan) {
    setError(null);
    if (n(p.price) === 0) {
      setDowngrade(p);
      return;
    }
    setCheckout({ plan: p, months: period === 'year' && hasYearly(p) ? 12 : 1 });
  }

  function onPaid(inv: Invoice) {
    setPaying(null);
    setNotice(inv.provisionalState === 'ACTIVE'
      ? `Payment reported. ${inv.planName} is on now; your invoice appears once we confirm the transfer.`
      : `Payment reported. ${inv.planName} switches on once we confirm the transfer.`);
    void reloadAll();
  }

  // ---------------------------------------------------------------- plan card helpers
  /** What a plan adds over the plan before it ("Everything in Studio, plus:"). */
  function highlights(index: number) {
    const p = plans[index];
    const mine = values[p.code] || {};
    const prev = index > 0 ? values[plans[index - 1].code] || {} : null;
    const out: string[] = [];
    for (const f of features) {
      const v = mine[f.code];
      if (f.kind === 'FEATURE') {
        if (v === true && (!prev || prev[f.code] !== true)) out.push(f.label);
      } else if (typeof v === 'number') {
        const pv = prev ? prev[f.code] : undefined;
        const better = !prev || (typeof pv === 'number' && pv >= 0 && (v < 0 || v > pv));
        if (better && (v !== 0 || !prev)) out.push(`${v < 0 ? 'Unlimited' : v.toLocaleString()} ${(f.unit || f.label).toLowerCase()}`);
      }
    }
    return out;
  }

  function cta(p: BillPlan, index: number) {
    const isCurrent = p.code === currentCode;
    const free = n(p.price) === 0;
    if (isCurrent && free) return { label: 'Your plan', disabled: true, primary: false };
    if (isCurrent) {
      if (cardActive) return { label: 'Your plan', disabled: true, primary: false };
      return { label: left != null && left <= 3 ? 'Renew now' : 'Renew / pay ahead', disabled: false, primary: left != null && left <= 3 };
    }
    if (free) return { label: `Move to ${p.name}`, disabled: cardActive, primary: false };
    return { label: index > currentIndex ? `Upgrade to ${p.name}` : `Switch to ${p.name}`, disabled: false, primary: index > currentIndex };
  }

  // ---------------------------------------------------------------- render
  if (loading) {
    return (
      <div className={s.page}>
        <div className={t.skel} style={{ height: 180 }} />
        <div className={s.planGrid}>{[0, 1, 2, 3].map((i) => <div key={i} className={t.skel} style={{ height: 320 }} />)}</div>
      </div>
    );
  }
  if (!data) {
    return <div className={`${t.alert} ${t.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> {error || 'Could not load your subscription.'}</div>;
  }

  const limits = features.filter((f) => f.kind === 'LIMIT' && USAGE_OF[f.code]);

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1>Subscription</h1>
          <p>Your Duemet plan, what you&apos;re using, and how to change it.</p>
        </div>
        <Link href={`${base}/payments?view=invoices`} className={`${t.btn} ${t.btnGhost}`}>
          <i className="fa-solid fa-file-invoice" /> Billing history
        </Link>
      </header>

      {error && <div className={`${t.alert} ${t.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> <span style={{ flex: 1 }}>{error}</span><button type="button" className={s.dismiss} onClick={() => setError(null)} aria-label="Dismiss">×</button></div>}
      {notice && <div className={`${t.alert} ${t.alertOk}`} role="status"><i className="fa-solid fa-circle-check" /> <span style={{ flex: 1 }}>{notice}</span><button type="button" className={s.dismiss} onClick={() => setNotice(null)} aria-label="Dismiss">×</button></div>}

      {/* ------------------------------------------------ where you stand */}
      <FrozenItemsPanel />

      <section className={s.hero} aria-label="Your plan">
        <div className={s.heroTop}>
          <div className={s.heroMain}>
            <span className={s.eyebrow}>Current plan</span>
            <div className={s.heroTitle}>
              <h2 className={s.heroName}>{current?.name || data.plan.planName}</h2>
              <span className={`${s.pill} ${status.tone}`}>{status.label}</span>
            </div>
            <p className={s.heroPrice}>
              {paid ? <>{money(current?.price, current?.currency)} <span>/ month</span></> : 'Free'}
            </p>
            <p className={s.heroLine}>{status.line}</p>
          </div>
          <div className={s.heroActions}>
            {cardFailed && current && (
              <button type="button" className={`${t.btn} ${t.btnPrimary}`} disabled={busy} onClick={() => payWithCard(current.code)}>
                <i className="fa-solid fa-credit-card" /> Update card
              </button>
            )}
            {!cardFailed && paid && !cardActive && !sub?.complimentary && current && !open && !provisional && (
              <button type="button" className={`${t.btn} ${left != null && left <= 3 ? t.btnPrimary : s.btnOutline}`} disabled={busy} onClick={() => choose(current)}>
                <i className="fa-solid fa-rotate" /> Renew
              </button>
            )}
            {currentIndex < plans.length - 1 && (
              <a href="#plans" className={`${t.btn} ${paid ? s.btnOutline : t.btnPrimary}`}>
                <i className="fa-solid fa-arrow-up" /> {paid ? 'Change plan' : 'Upgrade'}
              </a>
            )}
            {cardActive && (
              <button type="button" className={`${t.btn} ${s.btnOutline}`} disabled={busy} onClick={stopAutoRenew}>Turn off auto-renew</button>
            )}
          </div>
        </div>

        {ownerPlan && limits.length > 0 && (
          <div className={s.meters}>
            {limits.map((f) => {
              const max = n(ownerPlan.entitlements?.[f.code]);
              const used = n(ownerPlan.usage?.[USAGE_OF[f.code]]);
              const unlimited = max < 0;
              const pct = unlimited ? 0 : max === 0 ? (used > 0 ? 100 : 0) : Math.min(100, Math.round((used / max) * 100));
              const level = unlimited ? '' : pct >= 100 ? s.full : pct >= 80 ? s.warn : '';
              const next = ownerPlan.unlocksAt?.[f.code];
              return (
                <div key={f.code} className={s.meter}>
                  <div className={s.meterTop}>
                    <span>{f.label}{f.code === 'max_bookings_monthly' && <HelpTip tip="plan.bookings-limit" />}</span>
                    <strong>{used.toLocaleString()}<em> / {unlimited ? '∞' : max.toLocaleString()}</em></strong>
                  </div>
                  <div className={s.bar} role="progressbar" aria-label={`${f.label} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                    <span className={level} style={{ width: `${unlimited ? 3 : Math.max(pct, used > 0 ? 3 : 0)}%` }} />
                  </div>
                  <small className={level || s.muted}>
                    {unlimited ? 'No limit on your plan'
                      : pct >= 100
                        ? (f.code === 'max_bookings_monthly' ? 'Limit reached: online booking is paused until the 1st.' : 'Limit reached.') + (next ? ` ${next} allows more.` : '')
                        : pct >= 80 ? `Almost full.${next ? ` ${next} allows more.` : ''}`
                          : f.code === 'max_bookings_monthly' ? 'Resets on the 1st of each month.' : `${(max - used).toLocaleString()} left`}
                  </small>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ------------------------------------------------ needs attention */}
      {open && (
        <section className={s.attention} aria-label="Payment needed">
          <span className={s.attentionIcon}><i className={`fa-solid ${open.status === 'PAYMENT_SUBMITTED' ? 'fa-hourglass-half' : 'fa-file-invoice-dollar'}`} /></span>
          <div className={s.attentionBody}>
            <strong>
              {open.status === 'PAYMENT_SUBMITTED' ? 'Payment being checked' : 'Payment due'} · {open.planName}, {open.months} {open.months === 1 ? 'month' : 'months'} · {money(open.amount, open.currency)}
            </strong>
            <span>
              {open.status === 'PAYMENT_SUBMITTED'
                ? open.provisionalState === 'ACTIVE'
                  ? `${open.planName} is already on while we confirm your transfer (ref ${open.paymentReference}).`
                  : open.provisionalState === 'REVERTED'
                    ? `We couldn't confirm it in time, so your previous plan is back for now. ${open.planName} returns as soon as it's confirmed.`
                    : `We're confirming your transfer (ref ${open.paymentReference}). ${open.planName} switches on once it's confirmed.`
                : `Request ${billNumber(open)}, due ${dateLabel(open.dueDate)}.${open.adminNote ? ` Note from Duemet: ${open.adminNote}` : ''}`}
            </span>
          </div>
          <span className={`${t.chip} ${TONE[INVOICE_STATUS[open.status].tone]}`}>{INVOICE_STATUS[open.status].label}</span>
          {open.hasProof && (
            <button type="button" className={`${t.btn} ${t.btnSm} ${s.btnOutline}`}
              onClick={() => openAuthedFile(`/api/workspace/billing/invoices/${open.id}/proof`).catch(() => setError('Could not open the screenshot.'))}>
              <i className="fa-solid fa-image" /> Your screenshot
            </button>
          )}
          {open.status === 'ISSUED' && (
            <div className={s.attentionActions}>
              {plans.find((p) => p.code === open.planCode)?.cardReady && open.months === 1 && (
                <button type="button" className={`${t.btn} ${t.btnPrimary}`} disabled={busy} onClick={() => payWithCard(open.planCode)}>
                  <i className="fa-solid fa-credit-card" /> Pay by card
                </button>
              )}
              <button type="button" className={`${t.btn} ${plans.find((p) => p.code === open.planCode)?.cardReady ? t.btnGhost : t.btnPrimary}`} disabled={busy}
                onClick={() => setPaying({ planCode: open.planCode, planName: open.planName, months: open.months, amount: n(open.amount), currency: open.currency, invoiceId: open.id, reference: billNumber(open) })}>
                <i className="fa-solid fa-building-columns" /> Pay by bank or wallet
              </button>
              <button type="button" className={`${t.btn} ${t.btnGhost}`} disabled={busy} onClick={() => cancelRequest(open)}>Cancel</button>
            </div>
          )}
        </section>
      )}

      {/* ------------------------------------------------ plans */}
      <section id="plans" className={s.plansSection} aria-label="Plans">
        <div className={s.sectionHead}>
          <div>
            <h2>Plans</h2>
            <p>Prices in PKR. Upgrades switch on straight away; nothing is deleted when you change plans.</p>
          </div>
          {anyYearly && (
            <div className={s.periodToggle} role="radiogroup" aria-label="Billing period">
              <button type="button" role="radio" aria-checked={period === 'month'} className={period === 'month' ? s.periodOn : ''} onClick={() => setPeriod('month')}>Monthly</button>
              <button type="button" role="radio" aria-checked={period === 'year'} className={period === 'year' ? s.periodOn : ''} onClick={() => setPeriod('year')}>
                Yearly {bestSaving > 0 && <span className={s.saveTag}>save up to {bestSaving}%</span>}
              </button>
            </div>
          )}
        </div>

        <div className={s.planGrid}>
          {plans.map((p, i) => {
            const isCurrent = p.code === currentCode;
            const free = n(p.price) === 0;
            const yearly = period === 'year' && hasYearly(p);
            const button = cta(p, i);
            const list = highlights(i);
            return (
              <article key={p.code} className={`${s.planCard} ${p.highlight ? s.planPopular : ''} ${isCurrent ? s.planCurrent : ''}`}>
                {p.highlight && !isCurrent && <span className={s.ribbon}>Most popular</span>}
                {isCurrent && <span className={`${s.ribbon} ${s.ribbonCurrent}`}>Your plan</span>}
                <h3>{p.name}</h3>
                <p className={s.planDesc}>{p.description || ' '}</p>
                <div className={s.planPrice}>
                  {free ? <strong>Free</strong> : yearly ? <><strong>{money(p.yearlyPrice, p.currency)}</strong><span>/ year</span></> : <><strong>{money(p.price, p.currency)}</strong><span>/ month</span></>}
                </div>
                <p className={s.planSub}>
                  {free ? 'No card needed'
                    : yearly ? `${money(Math.round(n(p.yearlyPrice) / 12), p.currency)} a month · save ${money(n(p.price) * 12 - n(p.yearlyPrice), p.currency)}`
                      : period === 'year' ? 'Monthly billing only' : hasYearly(p) ? `or ${money(p.yearlyPrice, p.currency)} a year` : ' '}
                </p>
                <button type="button" className={`${t.btn} ${t.btnBlock} ${button.primary ? t.btnPrimary : t.btnGhost}`}
                  disabled={busy || button.disabled || open?.status === 'PAYMENT_SUBMITTED'} onClick={() => choose(p)}>
                  {button.label}
                </button>
                <div className={s.planList}>
                  <span className={s.planListHead}>{i === 0 ? 'Includes' : `Everything in ${plans[i - 1].name}, plus`}</span>
                  <ul>
                    {list.length === 0 && <li className={s.muted}>Same features, more room.</li>}
                    {list.map((x) => <li key={x}><i className="fa-solid fa-check" aria-hidden /> {x}</li>)}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
        {open?.status === 'PAYMENT_SUBMITTED' && <p className={s.muted}>You can change plan again once your last payment is confirmed.</p>}

        {features.length > 0 && (
          <div className={s.compare}>
            <button type="button" className={s.compareToggle} aria-expanded={showCompare} onClick={() => setShowCompare((v) => !v)}>
              <i className={`fa-solid fa-chevron-${showCompare ? 'up' : 'down'}`} /> {showCompare ? 'Hide' : 'Compare all'} features
            </button>
            {showCompare && (
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">Feature</th>
                      {plans.map((p) => <th key={p.code} scope="col" className={p.code === currentCode ? s.colCurrent : ''}>{p.name}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {features.map((f) => (
                      <tr key={f.code}>
                        <th scope="row">{f.label}{f.description && <small>{f.description}</small>}</th>
                        {plans.map((p) => {
                          const v = values[p.code]?.[f.code];
                          const label = valueLabel(f, v);
                          return (
                            <td key={p.code} className={p.code === currentCode ? s.colCurrent : ''}>
                              {label ?? (v === true ? <i className={`fa-solid fa-check ${s.yes}`} aria-label="Included" /> : <i className={`fa-solid fa-minus ${s.no}`} aria-label="Not included" />)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ------------------------------------------------ invoices */}
      <section className={s.invoices} aria-label="Recent invoices">
        <div className={s.sectionHead}>
          <div>
            <h2>Recent invoices</h2>
            <p>Invoices are issued once a payment is confirmed.</p>
          </div>
          <Link href={`${base}/payments?view=invoices`} className={`${t.btn} ${t.btnSm} ${t.btnGhost}`}>All invoices</Link>
        </div>
        {paidInvoices.length === 0 ? (
          <p className={s.muted}>No invoices yet.</p>
        ) : (
          <ul className={s.invoiceList}>
            {paidInvoices.map((inv) => (
              <li key={inv.id}>
                <span className={t.code}>{billNumber(inv)}</span>
                <span>{inv.planName} · {inv.months} {inv.months === 1 ? 'month' : 'months'}</span>
                <span className={s.muted}>{dateLabel(inv.paidAt || inv.createdAt)}</span>
                <strong>{money(inv.amount, inv.currency)}</strong>
                <a href={`/docs/invoice/${inv.id}`} target="_blank" rel="noreferrer" className={`${t.btn} ${t.btnSm} ${t.btnGhost}`}>View</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ------------------------------------------------ checkout */}
      <Modal open={!!checkout} title={checkout ? `${checkout.plan.code === currentCode ? 'Renew' : 'Get'} ${checkout.plan.name}` : ''} onClose={() => setCheckout(null)}
        footer={checkout && (
          <div className={t.btnRow} style={{ width: '100%', justifyContent: 'flex-end' }}>
            <button type="button" className={`${t.btn} ${t.btnGhost}`} onClick={() => setCheckout(null)}>Cancel</button>
            {checkout.plan.cardReady && checkout.months === 1 && !(checkout.plan.code === currentCode && cardActive) && (
              <button type="button" className={`${t.btn} ${t.btnPrimary}`} disabled={busy} onClick={() => payWithCard(checkout.plan.code)}>
                <i className="fa-solid fa-credit-card" /> Pay {money(termAmount(checkout.plan, 1), checkout.plan.currency)} by card
              </button>
            )}
            <button type="button" className={`${t.btn} ${checkout.plan.cardReady && checkout.months === 1 ? t.btnGhost : t.btnPrimary}`} disabled={busy}
              onClick={() => {
                const c = checkout;
                setCheckout(null);
                setPaying({ planCode: c.plan.code, planName: c.plan.name, months: c.months, amount: termAmount(c.plan, c.months), currency: c.plan.currency });
              }}>
              <i className="fa-solid fa-building-columns" /> Pay by bank or wallet
            </button>
          </div>
        )}>
        {checkout && (
          <div className={s.checkout}>
            <p className={s.muted} style={{ marginTop: 0 }}>{checkout.plan.description}</p>
            <span className={s.label}>How long</span>
            <div className={s.terms} role="radiogroup" aria-label="Length">
              {[...MONTH_TERMS, 12].map((m) => {
                const amount = termAmount(checkout.plan, m);
                const full = n(checkout.plan.price) * m;
                return (
                  <button key={m} type="button" role="radio" aria-checked={checkout.months === m}
                    className={`${s.term} ${checkout.months === m ? s.termOn : ''}`} onClick={() => setCheckout({ ...checkout, months: m })}>
                    <strong>{m === 12 ? '1 year' : `${m} ${m === 1 ? 'month' : 'months'}`}</strong>
                    <span>{money(amount, checkout.plan.currency)}</span>
                    {amount < full && <em>save {money(full - amount, checkout.plan.currency)}</em>}
                  </button>
                );
              })}
            </div>
            <div className={s.summary}>
              <span>Total today</span>
              <strong>{money(termAmount(checkout.plan, checkout.months), checkout.plan.currency)}</strong>
            </div>
            <ul className={s.howList}>
              {checkout.plan.cardReady && checkout.months === 1 && <li><i className="fa-solid fa-credit-card" /> <span><strong>Card:</strong> switches on straight away and renews monthly. Turn off any time.</span></li>}
              <li><i className="fa-solid fa-building-columns" /> <span><strong>Bank or wallet:</strong> send the amount to Duemet&apos;s account, then upload a screenshot of the payment with the transaction ID.</span></li>
              <li><i className="fa-solid fa-bolt" /> <span><strong>Switches on now:</strong> the plan works straight away while we check your payment (up to 5 days).</span></li>
              <li><i className="fa-solid fa-calendar-check" /> <span><strong>Full period from confirmation:</strong> once confirmed, it runs {checkout.months === 12 ? 'a full year' : checkout.months === 1 ? 'a full month' : `${checkout.months} full months`} from that day. If the payment can&apos;t be confirmed, the plan switches off.</span></li>
            </ul>
          </div>
        )}
      </Modal>

      {/* ------------------------------------------------ downgrade to free */}
      <Modal open={!!downgrade} title={downgrade ? `Move to ${downgrade.name}?` : ''} onClose={() => setDowngrade(null)}
        footer={downgrade && (
          <div className={t.btnRow} style={{ width: '100%', justifyContent: 'flex-end' }}>
            <button type="button" className={`${t.btn} ${t.btnGhost}`} onClick={() => setDowngrade(null)}>Keep {current?.name}</button>
            <button type="button" className={`${t.btn} ${t.btnDanger}`} disabled={busy} onClick={() => moveToFree(downgrade)}>Move to {downgrade.name}</button>
          </div>
        )}>
        {downgrade && (() => {
          const now = values[currentCode] || {};
          const after = values[downgrade.code] || {};
          const lost = features.filter((f) => (f.kind === 'FEATURE' ? now[f.code] === true && after[f.code] !== true
            : typeof now[f.code] === 'number' && typeof after[f.code] === 'number' && (n(now[f.code]) < 0 || n(after[f.code]) < n(now[f.code])) && n(after[f.code]) >= 0));
          return (
            <div className={s.checkout}>
              <p style={{ marginTop: 0 }}>Your paid features switch off straight away. <strong>Nothing is deleted</strong>: your data comes back when you upgrade again.</p>
              {lost.length > 0 && (
                <>
                  <span className={s.label}>What changes</span>
                  <ul className={s.lostList}>
                    {lost.map((f) => (
                      <li key={f.code}>
                        <i className="fa-solid fa-minus" /> {f.label}
                        {f.kind === 'LIMIT' && <span className={s.muted}> · {valueLabel(f, now[f.code])} → {valueLabel(f, after[f.code])}</span>}
                      </li>
                    ))}
                  </ul>
                  <p className={s.muted}>Anything over the new limits keeps working, but you can&apos;t add more until you&apos;re back under them.</p>
                </>
              )}
            </div>
          );
        })()}
      </Modal>

      <PlanPayModal payment={paying} payee={data.payee} onClose={() => setPaying(null)} onPaid={onPaid} />
    </div>
  );
}
