'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { CONTACT_EMAIL } from '@/components/legal/LegalPage';
import s from '@/components/legal/legal.module.css';

/** Self-service account deletion (Google Play and App Store require it, in the app and on the web). */
export default function DeleteAccount() {
  const { user, logout } = useAuth();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/users/me/delete', { method: 'POST', body: JSON.stringify({ confirm: confirm.trim() }) });
      setDone(true);
      logout();
    } catch (e: unknown) {
      setError((e as { message?: string })?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <>
        <h1>Your account has been deleted</h1>
        <p>Your personal details have been removed and you have been signed out on every device. Thank you for using Duemet.</p>
        <div className={s.actions}>
          <Link href="/" className={s.btn}>Back to Duemet</Link>
        </div>
      </>
    );
  }

  return (
    <>
      <h1>Delete your account</h1>
      <p className={s.updated}>Duemet on the web, Android and iPhone</p>

      <h2>What is deleted</h2>
      <ul>
        <li>Your name, email address, phone number and password.</li>
        <li>Saved addresses, favourites, waitlist places, notifications and notification settings.</li>
        <li>Your sign-ins on every device, and notifications to your phones.</li>
        <li>If you run a business alone on Duemet, its listing is taken off Explore and search.</li>
      </ul>
      <h2>What is kept</h2>
      <p>
        Businesses keep their records of bookings, payments and reviews for their accounts, but without your name,
        email or phone number: they show as &quot;Deleted user&quot;. Backups are overwritten within 14 days.
        Deleting can&apos;t be undone.
      </p>

      {user ? (
        <section className={`${s.card} ${s.danger}`}>
          <strong>Signed in as {user.email}</strong>
          <div className={s.field}>
            <label htmlFor="confirm-delete">Type DELETE to confirm</label>
            <input
              id="confirm-delete"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="DELETE"
            />
          </div>
          <div className={s.actions}>
            <button type="button" className={s.btnDanger} disabled={busy || confirm.trim() !== 'DELETE'} onClick={() => void remove()}>
              <i className="fa-solid fa-trash" /> {busy ? 'Deleting…' : 'Delete my account'}
            </button>
            <Link href="/" className={s.btnGhost}>Keep my account</Link>
          </div>
          {error && <p className={s.error} role="alert">{error}</p>}
        </section>
      ) : (
        <section className={s.card}>
          <strong>Sign in to delete your account</strong>
          <p>For your security, sign in first; you&apos;ll come straight back here.</p>
          <div className={s.actions}>
            <Link href="/auth/login?returnUrl=%2Fdelete-account" className={s.btn}>Sign in</Link>
          </div>
          <p>
            Can&apos;t sign in? Email <a href={`mailto:${CONTACT_EMAIL}?subject=Delete%20my%20Duemet%20account`}>{CONTACT_EMAIL}</a>{' '}
            from the address on your account and we&apos;ll delete it within 7 days.
          </p>
        </section>
      )}
    </>
  );
}
