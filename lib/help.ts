'use client';

import { loadPlatform } from '@/lib/platform';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

/** Who a guide is for. OWNER = business owner, PROVIDER = solo provider. */
export type HelpAudience = 'CUSTOMER' | 'OWNER' | 'PROVIDER' | 'STAFF';
export type HelpLang = 'en' | 'ur';

export type HelpArticle = {
  id: number;
  slug: string;
  category: string;
  audiences: string;
  pagePaths: string | null;
  title: string;
  summary: string | null;
  body: string;
  titleUr: string | null;
  summaryUr: string | null;
  bodyUr: string | null;
  videoUrl: string | null;
  sortOrder: number;
  published: boolean;
  helpfulYes: number;
  helpfulNo: number;
  updatedAt?: string | null;
};

export type TourStep = { selector: string; title: string; text: string; titleUr?: string | null; textUr?: string | null };
export type HelpTour = {
  key: string;
  title: string;
  audiences: string;
  pagePath: string;
  steps: TourStep[];
  active: boolean;
  version: number;
};
export type HelpTipRow = { key: string; label: string; pagePath: string | null; text: string; textUr: string | null };

export const AUDIENCE_LABEL: Record<HelpAudience, string> = {
  CUSTOMER: 'Customers',
  OWNER: 'Business owners',
  PROVIDER: 'Solo providers',
  STAFF: 'Staff',
};

/** The help audience for a signed-in user (null for admins and guests). */
export function audienceOf(user: { role?: string; listingMode?: string | null } | null | undefined): HelpAudience | null {
  if (!user) return null;
  if (user.role === 'CUSTOMER') return 'CUSTOMER';
  if (user.role === 'BUSINESS_STAFF') return 'STAFF';
  if (user.role === 'BUSINESS_OWNER') return user.listingMode === 'INDIVIDUAL' ? 'PROVIDER' : 'OWNER';
  return null;
}

/** Article text in the chosen language, falling back to English where no Urdu has been written. */
export function localized(a: HelpArticle, lang: HelpLang) {
  const ur = lang === 'ur';
  return {
    title: (ur && a.titleUr) || a.title,
    summary: (ur && a.summaryUr) || a.summary,
    body: (ur && a.bodyUr) || a.body,
    isUrdu: ur && !!a.bodyUr,
  };
}

const LANG_KEY = 'duemet_help_lang';

/** English / Urdu choice for help, remembered on this device. */
export function useHelpLang(): [HelpLang, (l: HelpLang) => void] {
  const [lang, setLang] = useState<HelpLang>('en');
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved choice once
      if (saved === 'ur' || saved === 'en') setLang(saved);
      else loadPlatform().then((p) => { if (p['region.defaultLanguage'] === 'ur') setLang('ur'); });
    } catch {
      /* ignore */
    }
  }, []);
  const set = useCallback((l: HelpLang) => {
    setLang(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);
  return [lang, set];
}

let tipsPromise: Promise<HelpTipRow[]> | null = null;
/** All field tips, fetched once per page load. */
export function loadTips(): Promise<HelpTipRow[]> {
  if (!tipsPromise) {
    tipsPromise = apiFetch<HelpTipRow[]>('/api/public/help/tips', { skipAuth: true }).catch(() => {
      tipsPromise = null;
      return [];
    });
  }
  return tipsPromise;
}

/** Support page for each kind of user. */
export function supportHref(audience: HelpAudience | null) {
  if (audience === 'CUSTOMER') return '/profile/support';
  if (audience === 'PROVIDER') return '/provider/support';
  if (audience === 'OWNER' || audience === 'STAFF') return '/business/support';
  return '/auth/login';
}

/** Ask the tour runner on this page to start its tour again. */
export function restartTour() {
  window.dispatchEvent(new CustomEvent('duemet:start-tour'));
}
