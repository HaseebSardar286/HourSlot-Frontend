'use client';

import type { Payee } from '@/lib/payments';
import s from './tools.module.css';

/** Duemet's bank and wallet details, shown wherever an owner pays a plan by transfer. */
export function PayeeDetails({ payee }: { payee?: Payee }) {
  if (!payee?.configured) {
    return (
      <p className={s.hint}>
        Duemet&apos;s account details are being set up. Open a support ticket and we&apos;ll send them to you.
      </p>
    );
  }
  const rows: [string, string | null | undefined][] = [
    ['Account title', payee.accountTitle],
    ['Bank', payee.bankName],
    ['Account number', payee.accountNumber],
    ['IBAN', payee.iban],
    ['JazzCash', payee.jazzcash],
    ['Easypaisa', payee.easypaisa],
  ];
  return (
    <div className={s.stack}>
      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: 0 }}>
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt className={s.hint}>{k}</dt>
            <dd style={{ margin: 0 }}><strong className={s.code}>{v}</strong></dd>
          </div>
        ))}
      </dl>
      {payee.instructions && <p className={s.hint}>{payee.instructions}</p>}
    </div>
  );
}
