'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { Payee } from '@/lib/payments';
import s from '@/components/workspace/tools.module.css';

const FIELDS: { key: keyof Payee; label: string; placeholder: string }[] = [
  { key: 'accountTitle', label: 'Account title', placeholder: 'Duemet (Pvt) Ltd' },
  { key: 'bankName', label: 'Bank', placeholder: 'e.g. Meezan Bank' },
  { key: 'accountNumber', label: 'Account number', placeholder: '' },
  { key: 'iban', label: 'IBAN', placeholder: 'PK..' },
  { key: 'raast', label: 'Raast ID', placeholder: 'Mobile number or Raast ID' },
  { key: 'jazzcash', label: 'JazzCash number', placeholder: '03xx xxxxxxx' },
  { key: 'easypaisa', label: 'Easypaisa number', placeholder: '03xx xxxxxxx' },
];

/** Super admin: where businesses send plan payments. Shown in every owner's payment window. */
export default function PayeePanel() {
  const [payee, setPayee] = useState<Payee | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (p: Payee) => {
    setPayee(p);
    setForm(Object.fromEntries([...FIELDS.map((f) => [f.key, String(p[f.key] ?? '')]), ['instructions', p.instructions ?? '']]));
  };

  useEffect(() => {
    apiFetch<Payee>('/api/admin/billing/payee').then(apply).catch(() => setMsg({ ok: false, text: 'Could not load the payment details.' }));
  }, []);

  async function save() {
    setBusy(true);
    try {
      apply(await apiFetch<Payee>('/api/admin/billing/payee', { method: 'PUT', body: JSON.stringify(form) }));
      setMsg({ ok: true, text: 'Saved. Businesses see these details the next time they open a payment.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as { message?: string })?.message || 'Could not save.' });
    } finally {
      setBusy(false);
    }
  }

  async function uploadQr(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      const data = new FormData();
      data.append('file', file);
      apply(await apiFetch<Payee>('/api/admin/billing/payee/qr', { method: 'POST', body: data }));
      setMsg({ ok: true, text: 'QR code uploaded.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as { message?: string })?.message || 'Could not upload the QR code.' });
    } finally {
      setBusy(false);
    }
  }

  async function removeQr() {
    setBusy(true);
    try {
      apply(await apiFetch<Payee>('/api/admin/billing/payee/qr', { method: 'DELETE' }));
      setMsg({ ok: true, text: 'QR code removed.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={s.panel}>
      <div className={s.panelHead}>
        <div className={s.panelHeadText}>
          <h2>Duemet&apos;s payment details</h2>
          <p>
            Where businesses send plan payments. They see these in the payment window, pay, then upload a screenshot.
            {payee && !payee.configured && <strong style={{ color: '#b45309' }}> Not set yet: businesses can&apos;t pay until you add at least one account.</strong>}
          </p>
        </div>
      </div>
      <div className={s.panelBody}>
        {msg && <div className={`${s.alert} ${msg.ok ? s.alertOk : s.alertErr}`} role="status" style={{ marginBottom: 12 }}>{msg.text}</div>}
        <div className={s.fieldGrid}>
          {FIELDS.map((f) => (
            <label key={f.key} className={s.field}>
              <span className={s.label}>{f.label}</span>
              <input className={s.input} value={form[f.key] ?? ''} maxLength={120} placeholder={f.placeholder}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            </label>
          ))}
          <label className={`${s.field} ${s.fieldFull}`}>
            <span className={s.label}>Instructions (optional)</span>
            <textarea className={s.textarea} rows={2} maxLength={600} value={form.instructions ?? ''}
              placeholder="e.g. Put your business name in the transfer remark."
              onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
          </label>
          <div className={`${s.field} ${s.fieldFull}`}>
            <span className={s.label}>Payment QR code (optional)</span>
            <div className={s.btnRow} style={{ alignItems: 'center' }}>
              {payee?.qrImageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={payee.qrImageUrl} alt="Duemet payment QR" style={{ width: 96, height: 96, objectFit: 'contain', border: '1px solid #e2e8f0', borderRadius: 6 }} />
              )}
              <label htmlFor="payee-qr" className={`${s.btn} ${s.btnGhost}`}>
                <i className="fa-solid fa-qrcode" /> {payee?.qrImageUrl ? 'Replace QR' : 'Upload QR'}
              </label>
              <input id="payee-qr" type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }}
                onChange={(e) => { void uploadQr(e.target.files?.[0] || null); e.target.value = ''; }} />
              {payee?.qrImageUrl && (
                <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={removeQr}>Remove</button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className={s.panelFoot}>
        <div className={s.btnRow} style={{ justifyContent: 'flex-end' }}>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save payment details'}</button>
        </div>
      </div>
    </section>
  );
}
