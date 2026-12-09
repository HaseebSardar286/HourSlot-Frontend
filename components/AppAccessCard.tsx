'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { disablePush, enablePush, getPushState, type PushState } from '@/lib/push';


const STATE_TEXT: Record<PushState, string> = {
  unsupported: "This browser can't show notifications. Try Chrome, Edge, Firefox or Safari.",
  'needs-install': 'On iPhone, notifications work only after adding Duemet to your Home Screen from Safari (Share, then Add to Home Screen).',
  'disabled-on-server': 'Notifications are not set up on this server yet.',
  denied: 'Notifications are blocked for this site. Allow them in your browser settings, then reload.',
  off: 'Get booking updates, job changes and waitlist alerts on this device.',
  on: 'Notifications are on for this device.',
};

/** "Turn on notifications" card for dashboards and the profile page. */
export default function AppAccessCard() {
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void getPushState().then(setPush);
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
    } catch (e: unknown) {
      setNote((e as { message?: string })?.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  if (push === null) return null;

  return (
    <section className="card" style={{ padding: 18, display: 'grid', gap: 10, marginBottom: 18 }}>
      <strong>
        <i className="fa-solid fa-bell" /> Notifications
      </strong>

      <p style={{ margin: 0, color: 'var(--text-muted)' }}>{STATE_TEXT[push]}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {push === 'off' && (
          <button type="button" className="btn btn-primary btn-sm" disabled={busy}
            onClick={() => void run(async () => setPush(await enablePush()))}>
            <i className="fa-solid fa-bell" /> Turn on notifications
          </button>
        )}
        {push === 'on' && (
          <>
            <button type="button" className="btn btn-outline btn-sm" disabled={busy}
              onClick={() => void run(async () => {
                await apiFetch('/api/push/test', { method: 'POST' });
                setNote('Test sent — it should appear in a few seconds.');
              })}>
              Send test
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
              onClick={() => void run(async () => {
                await disablePush();
                setPush('off');
              })}>
              Turn off
            </button>
          </>
        )}
      </div>
      {note && <p style={{ margin: 0 }}>{note}</p>}
    </section>
  );
}
