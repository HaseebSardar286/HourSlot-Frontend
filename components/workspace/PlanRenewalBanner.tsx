'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useOwnerPlan } from '@/lib/owner-plan-context';
import s from './tools.module.css';

const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/**
 * Owner-wide banner: from 3 days before a paid plan ends until it drops to Starter after the grace period.
 * Card auto-renew plans renew on their own, so the billing job never lets them reach here unpaid without a notice.
 */
export default function PlanRenewalBanner() {
  const { plan } = useOwnerPlan();
  const pathname = usePathname();
  if (!plan?.periodEnd || Number(plan.price) <= 0) return null;

  const end = new Date(plan.periodEnd);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysLeft = Math.round((new Date(end).setHours(0, 0, 0, 0) - today.getTime()) / 86400000);
  const grace = plan.graceDays ?? 7;
  if (daysLeft > 3 || daysLeft < -grace) return null;

  const planHref = pathname.startsWith('/provider') ? '/provider/plan' : '/business/plan';
  const dropDate = new Date(end.getTime() + grace * 86400000);
  const overdue = daysLeft < 0;

  return (
    <div className={`${s.alert} ${overdue ? s.alertErr : ''}`} role="status" data-flash-skip
      style={overdue ? { margin: '0 0 16px' } : { margin: '0 0 16px', background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
      <i className={`fa-solid ${overdue ? 'fa-triangle-exclamation' : 'fa-clock'}`} />
      <span style={{ flex: 1 }}>
        {overdue
          ? <>Your {plan.planName} payment is overdue. On <strong>{day(dropDate)}</strong> you move to Starter and paid features switch off. Nothing is deleted.</>
          : daysLeft === 0
            ? <>Your {plan.planName} plan ends <strong>today</strong>. Renew to keep your features without a break.</>
            : <>Your {plan.planName} plan ends in <strong>{daysLeft} {daysLeft === 1 ? 'day' : 'days'}</strong> ({day(end)}).</>}
      </span>
      {!pathname.startsWith(planHref) && (
        <Link href={planHref} className={`${s.btn} ${s.btnSm} ${s.btnPrimary}`}>Renew</Link>
      )}
    </div>
  );
}
