'use client';

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import type { HelpAudience, HelpLang, HelpTour } from '@/lib/help';
import h from './help.module.css';

type Rect = { top: number; left: number; width: number; height: number };

const seenKey = (t: HelpTour) => `duemet_tour_${t.key}_v${t.version}`;

/**
 * Guided tour for the current page (Admin → Help content → Tours). Runs once per person per tour version; the
 * "?" panel can start it again. Steps whose element is not on the page are skipped.
 */
export default function TourRunner({ audience, lang, onAvailable }: {
  audience: HelpAudience;
  lang: HelpLang;
  onAvailable?: (has: boolean) => void;
}) {
  const pathname = usePathname();
  const [tour, setTour] = useState<HelpTour | null>(null);
  const [running, setRunning] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    let gone = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- new page, new tour
    setRunning(false);
    apiFetch<HelpTour[]>(`/api/public/help/tours?path=${encodeURIComponent(pathname)}&audience=${audience}`, { skipAuth: true })
      .then((rows) => {
        if (gone) return;
        const t = rows[0] || null;
        setTour(t);
        onAvailable?.(!!t);
        if (!t) return;
        let seen = false;
        try {
          seen = localStorage.getItem(seenKey(t)) === 'done';
        } catch {
          /* ignore */
        }
        // First visit: start after the page has drawn.
        if (!seen) window.setTimeout(() => { if (!gone) { setIndex(0); setRunning(true); } }, 1400);
      })
      .catch(() => onAvailable?.(false));
    return () => { gone = true; };
  }, [pathname, audience, onAvailable]);

  useEffect(() => {
    const start = () => { if (tour) { setIndex(0); setRunning(true); } };
    window.addEventListener('duemet:start-tour', start);
    return () => window.removeEventListener('duemet:start-tour', start);
  }, [tour]);

  const finish = useCallback(() => {
    setRunning(false);
    if (tour) {
      try {
        localStorage.setItem(seenKey(tour), 'done');
      } catch {
        /* ignore */
      }
    }
  }, [tour]);

  // Find the element for this step (skipping missing ones) and follow it on scroll/resize.
  useLayoutEffect(() => {
    if (!running || !tour) return;
    let i = index;
    let el: Element | null = null;
    while (i < tour.steps.length) {
      try {
        el = document.querySelector(tour.steps[i].selector);
      } catch {
        el = null;
      }
      if (el && (el as HTMLElement).offsetParent !== null) break;
      el = null;
      i++;
    }
    if (i >= tour.steps.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- nothing left to show
      finish();
      return;
    }
    if (i !== index) {
      setIndex(i);
      return;
    }
    const target = el as HTMLElement;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const measure = () => {
      const r = target.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    measure();
    const t = window.setTimeout(measure, 350);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [running, tour, index, finish]);

  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, finish]);

  if (!running || !tour || !rect) return null;
  const step = tour.steps[index];
  const ur = lang === 'ur';
  const title = (ur && step.titleUr) || step.title;
  const text = (ur && step.textUr) || step.text;
  const last = index === tour.steps.length - 1;

  // Card goes below the element when there is room, otherwise above; kept on screen.
  const pad = 8;
  const cardW = Math.min(340, window.innerWidth - 24);
  const below = rect.top + rect.height + 200 < window.innerHeight;
  const top = below ? rect.top + rect.height + pad + 8 : Math.max(12, rect.top - pad - 8 - 190);
  const left = Math.min(Math.max(12, rect.left), window.innerWidth - cardW - 12);

  return (
    <div className={h.tourLayer} role="dialog" aria-modal="true" aria-label={title}>
      <div className={h.tourHole} style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      <div className={h.tourCard} style={{ top, left, width: cardW }} dir={ur && step.textUr ? 'rtl' : undefined}>
        <span className={h.tourCount}>{index + 1} / {tour.steps.length}</span>
        <strong>{title}</strong>
        <p>{text}</p>
        <div className={h.tourBtns}>
          <button type="button" className={h.tourSkip} onClick={finish}>{ur ? 'چھوڑیں' : 'Skip tour'}</button>
          {index > 0 && <button type="button" className={h.tourBack} onClick={() => setIndex(index - 1)}>{ur ? 'پیچھے' : 'Back'}</button>}
          <button type="button" className={h.tourNext} onClick={() => (last ? finish() : setIndex(index + 1))}>
            {last ? (ur ? 'ختم' : 'Done') : (ur ? 'اگلا' : 'Next')}
          </button>
        </div>
      </div>
    </div>
  );
}
