'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { AUDIENCE_LABEL, audienceOf, localized, supportHref, useHelpLang, type HelpArticle, type HelpAudience } from '@/lib/help';
import c from './help-centre.module.css';

const ROLE_ICON: Record<HelpAudience, string> = {
  CUSTOMER: 'fa-user',
  OWNER: 'fa-store',
  PROVIDER: 'fa-user-tie',
  STAFF: 'fa-id-badge',
};

/** Public Help Centre: every published guide, by role, searchable, in English or Urdu. */
function HelpCentre() {
  const params = useSearchParams();
  const { user } = useAuth();
  const [lang, setLang] = useHelpLang();
  const [articles, setArticles] = useState<HelpArticle[] | null>(null);
  const [query, setQuery] = useState(params.get('q') || '');
  const [role, setRole] = useState<HelpAudience | 'ALL'>('ALL');

  useEffect(() => {
    apiFetch<HelpArticle[]>('/api/public/help/articles', { skipAuth: true }).then(setArticles).catch(() => setArticles([]));
  }, []);

  // Start on the signed-in person's own role.
  useEffect(() => {
    const mine = audienceOf(user);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- default tab from the session
    if (mine) setRole(mine);
  }, [user]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (articles || []).filter((a) => (role === 'ALL' || `,${a.audiences},`.includes(`,${role},`))
      && (!q || [a.title, a.summary, a.body, a.titleUr, a.summaryUr, a.bodyUr].join(' ').toLowerCase().includes(q)));
  }, [articles, role, query]);

  const byCategory = useMemo(() => {
    const out: { category: string; rows: HelpArticle[] }[] = [];
    for (const a of shown) {
      const g = out.find((x) => x.category === a.category);
      if (g) g.rows.push(a);
      else out.push({ category: a.category, rows: [a] });
    }
    return out;
  }, [shown]);

  const ur = lang === 'ur';

  return (
    <div className={c.page}>
      <header className={c.top}>
        <Link href="/" className={c.brand}><i className="fa-solid fa-calendar-check" /> Duemet</Link>
        <div className={c.lang} role="radiogroup" aria-label="Language">
          <button type="button" role="radio" aria-checked={!ur} className={!ur ? c.langOn : ''} onClick={() => setLang('en')}>English</button>
          <button type="button" role="radio" aria-checked={ur} className={ur ? c.langOn : ''} onClick={() => setLang('ur')}>اردو</button>
        </div>
      </header>

      <section className={c.hero}>
        <h1>{ur ? 'ہم آپ کی کیسے مدد کر سکتے ہیں؟' : 'How can we help?'}</h1>
        <p>{ur ? 'مختصر، قدم بہ قدم رہنمائی۔' : 'Short, step-by-step guides for using Duemet.'}</p>
        <div className={c.search}>
          <i className="fa-solid fa-magnifying-glass" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search help"
            placeholder={ur ? 'تلاش کریں، مثلاً "بکنگ منسوخ"' : 'Search, e.g. "cancel a booking"'} />
        </div>
      </section>

      <div className={c.roles} role="tablist" aria-label="I am a">
        <button type="button" role="tab" aria-selected={role === 'ALL'} className={role === 'ALL' ? c.roleOn : ''} onClick={() => setRole('ALL')}>
          <i className="fa-solid fa-border-all" /> {ur ? 'سب' : 'Everything'}
        </button>
        {(Object.keys(AUDIENCE_LABEL) as HelpAudience[]).map((r) => (
          <button key={r} type="button" role="tab" aria-selected={role === r} className={role === r ? c.roleOn : ''} onClick={() => setRole(r)}>
            <i className={`fa-solid ${ROLE_ICON[r]}`} /> {AUDIENCE_LABEL[r]}
          </button>
        ))}
      </div>

      <main className={c.main}>
        {articles === null ? (
          <div className={c.grid}>{[0, 1, 2, 3].map((i) => <div key={i} className={c.skel} />)}</div>
        ) : byCategory.length === 0 ? (
          <p className={c.empty}>{ur ? 'کوئی رہنمائی نہیں ملی۔' : 'No guides match. Try other words, or contact support.'}</p>
        ) : byCategory.map((g) => (
          <section key={g.category} className={c.group}>
            <h2>{g.category}</h2>
            <div className={c.grid}>
              {g.rows.map((a) => {
                const t = localized(a, lang);
                return (
                  <Link key={a.id} href={`/help/${a.slug}`} className={c.card} dir={ur && a.titleUr ? 'rtl' : undefined}>
                    <strong>{t.title}</strong>
                    {t.summary && <span>{t.summary}</span>}
                    {a.videoUrl && <em><i className="fa-solid fa-circle-play" /> {ur ? 'ویڈیو' : 'Video'}</em>}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </main>

      <footer className={c.foot}>
        <strong>{ur ? 'ابھی بھی مدد چاہیے؟' : 'Still need help?'}</strong>
        <span>{ur ? 'ہماری ٹیم سے رابطہ کریں۔' : 'Our team is happy to help.'}</span>
        <Link href={supportHref(audienceOf(user))} className={c.cta}><i className="fa-solid fa-headset" /> {ur ? 'سپورٹ سے رابطہ' : 'Contact support'}</Link>
      </footer>
    </div>
  );
}

export default function HelpPage() {
  return (
    <Suspense fallback={null}>
      <HelpCentre />
    </Suspense>
  );
}
