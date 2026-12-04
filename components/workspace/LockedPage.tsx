'use client';

import Link from 'next/link';
import s from './tools.module.css';

/** Shown in place of a page the owner's plan doesn't open (rules set in Admin → Plans & limits → Menus). */
export default function LockedPage({ label, planName, unlocksAt, planHref }: {
  label: string;
  planName?: string | null;
  unlocksAt?: string | null;
  planHref: string;
}) {
  return (
    <div className={s.page}>
      <div className={s.panel} style={{ maxWidth: 560, margin: '48px auto', padding: '32px 28px', textAlign: 'center' }}>
        <span className={s.iconTile} style={{ margin: '0 auto 14px' }}><i className="fa-solid fa-lock" /></span>
        <h1 style={{ margin: '0 0 8px', fontSize: '1.3rem', color: '#0f172a' }}>{label} isn&apos;t on your plan</h1>
        <p style={{ margin: '0 0 20px', color: '#475569' }}>
          {planName ? `Your ${planName} plan` : 'Your plan'} doesn&apos;t include {label.toLowerCase()}.
          {unlocksAt ? ` Upgrade to ${unlocksAt} to open it.` : ' Upgrade to open it.'} Nothing you&apos;ve set up is lost.
        </p>
        <Link href={planHref} className={`${s.btn} ${s.btnPrimary}`}>
          <i className="fa-solid fa-crown" /> See plans
        </Link>
      </div>
    </div>
  );
}
