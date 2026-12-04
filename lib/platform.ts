'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

/** Public platform settings (Admin → Settings): brand, sign-up switches, maintenance, regional defaults. */
export type PlatformSettings = Record<string, string | number | boolean>;

let cached: PlatformSettings | null = null;
let pending: Promise<PlatformSettings> | null = null;

export function loadPlatform(): Promise<PlatformSettings> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = apiFetch<PlatformSettings>('/api/public/platform', { skipAuth: true })
      .then((p) => (cached = p || {}))
      .catch(() => {
        pending = null;
        return {};
      });
  }
  return pending;
}

/** Platform settings for the current page (empty object until loaded). */
export function usePlatform(): PlatformSettings {
  const [p, setP] = useState<PlatformSettings>(cached || {});
  useEffect(() => {
    let gone = false;
    loadPlatform().then((v) => { if (!gone) setP(v); });
    return () => { gone = true; };
  }, []);
  return p;
}

export const str = (p: PlatformSettings, key: string) => (typeof p[key] === 'string' ? (p[key] as string) : '');

/** Operating countries (ISO codes); empty = everywhere. */
export function operatingCountries(p: PlatformSettings): string[] {
  return str(p, 'region.operatingCountries').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
}
