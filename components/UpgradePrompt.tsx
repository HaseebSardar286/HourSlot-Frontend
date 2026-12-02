'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import s from '@/components/workspace/tools.module.css';

/**
 * One upgrade prompt for the whole owner app. lib/api.ts fires `duemet:plan-limit` whenever the server answers
 * PLAN_LIMIT ("Your Starter plan allows 3 staff. Upgrade to Studio to add more."), wherever it happened.
 */
export default function UpgradePrompt() {
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const planHref = pathname.startsWith('/provider') ? '/provider/plan' : '/business/plan';

  useEffect(() => {
    let last = 0;
    const onLimit = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string }>).detail;
      // Several gated calls on one page load fire together: show the first only.
      if (Date.now() - last < 1500) return;
      last = Date.now();
      setMessage(detail?.message || 'This needs a higher plan.');
    };
    window.addEventListener('duemet:plan-limit', onLimit);
    return () => window.removeEventListener('duemet:plan-limit', onLimit);
  }, []);

  // Never cover the plan page itself.
  const open = !!message && !pathname.startsWith(planHref);

  return (
    <Modal
      open={open}
      title="Upgrade to continue"
      onClose={() => setMessage(null)}
      footer={
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setMessage(null)}>Not now</button>
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary}`}
            onClick={() => {
              setMessage(null);
              router.push(planHref);
            }}
          >
            <i className="fa-solid fa-crown" /> See plans
          </button>
        </div>
      }
    >
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <span className={s.iconTile} style={{ flex: 'none' }}><i className="fa-solid fa-lock" /></span>
        <div>
          <p style={{ margin: '0 0 6px', fontWeight: 600, color: '#0f172a' }}>{message}</p>
          <p className={s.hint} style={{ margin: 0 }}>
            Nothing you&apos;ve already set up is lost. Upgrading switches this on straight away.
          </p>
        </div>
      </div>
    </Modal>
  );
}
