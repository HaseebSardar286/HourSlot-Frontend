'use client';

import { usePlatform, str } from '@/lib/platform';

/** Site-wide notice while Admin → Settings → maintenance mode is on. */
export default function MaintenanceBanner() {
  const p = usePlatform();
  if (p['maintenance.enabled'] !== true) return null;
  const msg = str(p, 'maintenance.message') || 'Duemet is undergoing maintenance. Some features may be unavailable.';
  return (
    <div role="status" style={{ background: '#fef3c7', color: '#92400e', borderBottom: '1px solid #fde68a', padding: '8px 16px', fontSize: '0.86rem', textAlign: 'center' }}>
      <i className="fa-solid fa-screwdriver-wrench" aria-hidden /> {msg}
    </div>
  );
}
