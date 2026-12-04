'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { localized, restartTour, supportHref, useHelpLang, type HelpArticle, type HelpAudience } from '@/lib/help';
import ArticleView from './ArticleView';
import TourRunner from './TourRunner';
import h from './help.module.css';

/**
 * The "?" button on every signed-in page: guides for this page first, then search across all guides for this
 * kind of user, English/Urdu switch, restart the tour, and contact support. Content: Admin → Help content.
 */
export default function HelpPanel({ audience }: { audience: HelpAudience | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useHelpLang();
  const [pageArticles, setPageArticles] = useState<HelpArticle[]>([]);
  const [all, setAll] = useState<HelpArticle[] | null>(null);
  const [query, setQuery] = useState('');
  const [reading, setReading] = useState<HelpArticle | null>(null);
  const [hasTour, setHasTour] = useState(false);

  // Guides for this page (refreshed when the page changes).
  useEffect(() => {
    if (!audience) return;
    let gone = false;
    apiFetch<HelpArticle[]>(`/api/public/help/page?path=${encodeURIComponent(pathname)}&audience=${audience}`, { skipAuth: true })
      .then((rows) => { if (!gone) setPageArticles(rows); })
      .catch(() => { if (!gone) setPageArticles([]); });
    return () => { gone = true; };
  }, [pathname, audience]);

  const loadAll = useCallback(() => {
    if (all || !audience) return;
    apiFetch<HelpArticle[]>(`/api/public/help/articles?audience=${audience}`, { skipAuth: true }).then(setAll).catch(() => setAll([]));
  }, [all, audience]);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load the full list the first time the panel opens
    loadAll();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loadAll]);

  // Close the article when the page changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset per page
    setReading(null);
  }, [pathname]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !all) return [];
    return all.filter((a) => [a.title, a.summary, a.body, a.titleUr, a.bodyUr].join(' ').toLowerCase().includes(q)).slice(0, 12);
  }, [query, all]);

  if (!audience) return null;
  const ur = lang === 'ur';
  const others = (all || []).filter((a) => !pageArticles.some((p) => p.id === a.id));

  const row = (a: HelpArticle) => {
    const t = localized(a, lang);
    return (
      <li key={a.id}>
        <button type="button" className={h.row} onClick={() => setReading(a)}>
          <i className="fa-regular fa-file-lines" aria-hidden />
          <span dir={ur && a.titleUr ? 'rtl' : undefined}>
            <strong>{t.title}</strong>
            {t.summary && <em>{t.summary}</em>}
          </span>
          <i className="fa-solid fa-chevron-right" aria-hidden />
        </button>
      </li>
    );
  };

  return (
    <>
      <TourRunner audience={audience} lang={lang} onAvailable={setHasTour} />
      <button type="button" className={h.fab} data-tour="help-button" aria-label="Help" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <i className={`fa-solid ${open ? 'fa-xmark' : 'fa-question'}`} />
      </button>

      {open && <button type="button" className={h.scrim} aria-label="Close help" onClick={() => setOpen(false)} />}
      <aside className={`${h.panel} ${open ? h.panelOpen : ''}`} role="dialog" aria-label="Help" aria-hidden={!open}>
        <header className={h.panelHead}>
          {reading ? (
            <button type="button" className={h.back} onClick={() => setReading(null)}><i className="fa-solid fa-arrow-left" /> {ur ? 'واپس' : 'Back'}</button>
          ) : (
            <strong>{ur ? 'مدد' : 'Help'}</strong>
          )}
          <div className={h.langSwitch} role="radiogroup" aria-label="Language">
            <button type="button" role="radio" aria-checked={!ur} className={!ur ? h.langOn : ''} onClick={() => setLang('en')}>English</button>
            <button type="button" role="radio" aria-checked={ur} className={ur ? h.langOn : ''} onClick={() => setLang('ur')}>اردو</button>
          </div>
          <button type="button" className={h.close} aria-label="Close help" onClick={() => setOpen(false)}><i className="fa-solid fa-xmark" /></button>
        </header>

        <div className={h.panelBody}>
          {reading ? (
            <>
              <h2 className={h.readingTitle} dir={ur && reading.titleUr ? 'rtl' : undefined}>{localized(reading, lang).title}</h2>
              <ArticleView article={reading} lang={lang} compact />
              <Link className={h.openFull} href={`/help/${reading.slug}`} target="_blank"><i className="fa-solid fa-up-right-from-square" /> {ur ? 'مکمل صفحہ کھولیں' : 'Open as a page (to share)'}</Link>
            </>
          ) : (
            <>
              <div className={h.search}>
                <i className="fa-solid fa-magnifying-glass" aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={ur ? 'مدد تلاش کریں…' : 'Search help, e.g. "cancel booking"'} aria-label="Search help" />
              </div>

              {query.trim() ? (
                <>
                  <h3 className={h.sectionLabel}>{ur ? 'نتائج' : 'Results'}</h3>
                  {all === null ? <p className={h.muted}>…</p> : results.length === 0 ? (
                    <p className={h.muted}>{ur ? 'کچھ نہیں ملا۔ نیچے سپورٹ سے رابطہ کریں۔' : 'Nothing found. Try other words or contact support below.'}</p>
                  ) : <ul className={h.list}>{results.map(row)}</ul>}
                </>
              ) : (
                <>
                  {pageArticles.length > 0 && (
                    <>
                      <h3 className={h.sectionLabel}>{ur ? 'اس صفحے کے لیے' : 'For this page'}</h3>
                      <ul className={h.list}>{pageArticles.map(row)}</ul>
                    </>
                  )}
                  {hasTour && (
                    <button type="button" className={h.tourBtn} onClick={() => { setOpen(false); restartTour(); }}>
                      <i className="fa-solid fa-route" /> {ur ? 'اس صفحے کا ٹور دوبارہ دیکھیں' : 'Show me around this page'}
                    </button>
                  )}
                  <h3 className={h.sectionLabel}>{ur ? 'تمام رہنمائی' : 'All guides'}</h3>
                  {all === null ? <p className={h.muted}>…</p> : <ul className={h.list}>{others.map(row)}</ul>}
                </>
              )}
            </>
          )}
        </div>

        <footer className={h.panelFoot}>
          <span>{ur ? 'ابھی بھی مسئلہ ہے؟' : 'Still stuck?'}</span>
          <Link href={supportHref(audience)} className={h.supportBtn} onClick={() => setOpen(false)}>
            <i className="fa-solid fa-headset" /> {ur ? 'سپورٹ سے رابطہ کریں' : 'Contact support'}
          </Link>
          <Link href="/help" target="_blank" className={h.centreLink}>{ur ? 'ہیلپ سینٹر' : 'Help Centre'}</Link>
        </footer>
      </aside>
    </>
  );
}
