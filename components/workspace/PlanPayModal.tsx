'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import Modal from '@/components/Modal';
import Dropdown from '@/components/ui/Dropdown';
import { METHOD_ICON, METHOD_LABEL, money, type Invoice, type MethodType, type Payee } from '@/lib/payments';
import { PayeeDetails } from './PayeeDetails';
import s from './tools.module.css';

export type PlanPayment = {
  planCode: string;
  planName: string;
  months: number;
  amount: number;
  currency: string;
  /** Paying an existing request (e.g. a renewal reminder) instead of starting a new one. */
  invoiceId?: number;
  reference?: string | null;
};

const PAY_METHODS: MethodType[] = ['BANK_TRANSFER', 'RAAST', 'JAZZCASH', 'EASYPAISA'];
const ACCOUNT_LABEL: Partial<Record<MethodType, string>> = {
  BANK_TRANSFER: 'Your account number or IBAN',
  RAAST: 'Your Raast ID or IBAN',
  JAZZCASH: 'Your JazzCash number',
  EASYPAISA: 'Your Easypaisa number',
};

/**
 * Pay by bank or wallet: shows Duemet's account and the amount, then the owner enters the account they paid
 * from and the transaction ID. Nothing is created until they submit.
 */
export default function PlanPayModal({ payment, payee, onClose, onPaid }: {
  payment: PlanPayment | null;
  payee?: Payee;
  onClose: () => void;
  onPaid: (inv: Invoice) => void;
}) {
  const [form, setForm] = useState({ methodType: 'BANK_TRANSFER' as MethodType, payerName: '', payerAccount: '', reference: '', note: '' });
  const [proof, setProof] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const ready = form.payerName.trim() && form.payerAccount.trim() && form.reference.trim() && proof;

  function pickProof(file: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    if (file && !/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setErr('Upload the screenshot as a JPG, PNG or WebP image.');
      setProof(null);
      setPreview(null);
      return;
    }
    if (file && file.size > 8 * 1024 * 1024) {
      setErr('The screenshot must be 8 MB or smaller.');
      setProof(null);
      setPreview(null);
      return;
    }
    setErr(null);
    setProof(file);
    setPreview(file ? URL.createObjectURL(file) : null);
  }

  async function submit() {
    if (!payment) return;
    setBusy(true);
    setErr(null);
    try {
      // Multipart: the screenshot travels with the details in one request.
      const data = new FormData();
      Object.entries(form).forEach(([k, v]) => data.append(k, v));
      data.append('planCode', payment.planCode);
      data.append('months', String(payment.months));
      if (payment.invoiceId) data.append('invoiceId', String(payment.invoiceId));
      if (proof) data.append('proof', proof);
      const inv = await apiFetch<Invoice>('/api/workspace/billing/pay', { method: 'POST', body: data });
      setForm({ methodType: 'BANK_TRANSFER', payerName: '', payerAccount: '', reference: '', note: '' });
      pickProof(null);
      onPaid(inv);
    } catch (e) {
      setErr((e as { message?: string })?.message || 'Could not submit the payment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={!!payment}
      wide
      title={payment ? `Pay for ${payment.planName}` : 'Pay'}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className={s.btnRow} style={{ justifyContent: 'flex-end' }}>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy || !ready} onClick={submit}>
            {busy ? 'Submitting…' : 'Submit payment'}
          </button>
        </div>
      )}
    >
      {payment && (
        <div className={s.stack}>
          {err && <div className={`${s.alert} ${s.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> {err}</div>}

          <div className={`${s.alert} ${s.alertOk}`} role="note">
            <i className="fa-solid fa-receipt" />
            <span>
              <strong>{money(payment.amount, payment.currency)}</strong> for {payment.planName}, {payment.months}{' '}
              {payment.months === 1 ? 'month' : 'months'}
            </span>
          </div>

          <div className={s.fieldGrid}>
            <div className={s.stack}>
              <h3 style={{ margin: 0, fontSize: 15 }}>1. Send the amount to Duemet</h3>
              <PayeeDetails payee={payee} />
              {payment.reference && (
                <p className={s.hint}>Put <strong className={s.code}>{payment.reference}</strong> in the transfer remark if your app allows it.</p>
              )}
            </div>

            <div className={s.stack}>
              <h3 style={{ margin: 0, fontSize: 15 }}>2. Your payment details</h3>
              <label className={s.field}>
                <span className={s.label}>Paid by</span>
                <Dropdown id="pp-method" aria-label="Paid by" value={form.methodType}
                  onChange={(v) => setForm({ ...form, methodType: v as MethodType })}
                  options={PAY_METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m], icon: METHOD_ICON[m] }))} />
              </label>
              <label className={s.field}>
                <span className={s.label}>Account holder name</span>
                <input id="pp-name" className={s.input} value={form.payerName} maxLength={120} autoComplete="name"
                  onChange={(e) => setForm({ ...form, payerName: e.target.value })} placeholder="As it appears on your account" />
              </label>
              <label className={s.field}>
                <span className={s.label}>{ACCOUNT_LABEL[form.methodType] || 'Your account number'}</span>
                <input id="pp-account" className={s.input} value={form.payerAccount} maxLength={64}
                  onChange={(e) => setForm({ ...form, payerAccount: e.target.value })} />
              </label>
              <label className={s.field}>
                <span className={s.label}>Transaction ID</span>
                <input id="pp-ref" className={s.input} value={form.reference} maxLength={120}
                  onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="From your bank or wallet app" />
              </label>
              <div className={s.field}>
                <span className={s.label}>Screenshot of the payment</span>
                <label htmlFor="pp-proof" className={s.btn + ' ' + s.btnGhost} style={{ justifyContent: 'center', borderStyle: 'dashed', borderWidth: 1, borderColor: '#cbd5e1' }}>
                  <i className="fa-solid fa-image" /> {proof ? 'Change screenshot' : 'Upload screenshot'}
                </label>
                <input id="pp-proof" type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }}
                  onChange={(e) => pickProof(e.target.files?.[0] || null)} />
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="Your payment screenshot" style={{ maxHeight: 160, maxWidth: '100%', objectFit: 'contain', borderRadius: 6, border: '1px solid #e2e8f0', marginTop: 6 }} />
                ) : (
                  <span className={s.hint}>Required. The confirmation screen from your bank or wallet app, showing the amount and transaction ID.</span>
                )}
              </div>
              <label className={s.field}>
                <span className={s.label}>Note (optional)</span>
                <input id="pp-note" className={s.input} value={form.note} maxLength={500}
                  onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </label>
            </div>
          </div>

          <p className={s.hint}>
            Submit after the money has left your account. Your plan switches on straight away while we check the payment
            (up to five days). Once confirmed, your plan runs for the full {payment.months === 1 ? 'month' : `${payment.months} months`} from
            that day and your invoice appears under Payments › Duemet invoices. If we can&apos;t confirm it, the plan switches off.
          </p>
        </div>
      )}
    </Modal>
  );
}
