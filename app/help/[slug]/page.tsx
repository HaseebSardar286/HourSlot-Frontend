'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { audienceOf, localized, supportHref, useHelpLang, type HelpArticle } from '@/lib/help';
import ArticleView from '@/components/help/ArticleView';
import c from '../help-centre.module.css';

/** One guide as its own page, so support can share the link on WhatsApp. */
export default function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { user } = useAuth();
  const [lang, setLang] = useHelpLang();
  const [article, setArticle] = useState<HelpArticle | null>(null);
  const [missing, setMissing] = useState(false);
  const [related, setRelated] = useState<HelpArticle[]>([]);

  useEffect(() => {
    apiFetch<HelpArticle>(`/api/public/help/articles/${encodeURIComponent(slug)}`, { skipAuth: true })
      .then((a) => {
        setArticle(a);
        document.title = `${a.title} · Duemet Help`;
        apiFetch<HelpArticle[]>('/api/public/help/articles', { skipAuth: true })
          .then((all) => setRelated(all.filter((x) => x.slug !== a.slug && x.category === a.category).slice(0, 4)))
          .catch(() => undefined);
      })
      .catch(() => setMissing(true));
  }, [slug]);

  const ur = lang === 'ur';

  return (
    <div className={c.page}>
      <header className={c.top}>
        <Link href="/help" className={c.brand}><i className="fa-solid fa-arrow-left" /> {ur ? 'ہیلپ سینٹر' : 'Help Centre'}</Link>
        <div className={c.lang} role="radiogroup" aria-label="Language">
          <button type="button" role="radio" aria-checked={!ur} className={!ur ? c.langOn : ''} onClick={() => setLang('en')}>English</button>
          <button type="button" role="radio" aria-checked={ur} className={ur ? c.langOn : ''} onClick={() => setLang('ur')}>اردو</button>
        </div>
      </header>
      <main className={c.articleMain}>
        {missing ? (
          <div className={c.empty}>
            <p>{ur ? 'یہ رہنمائی نہیں ملی۔' : 'This guide was not found. It may have been moved.'}</p>
            <Link href="/help" className={c.cta}>{ur ? 'تمام رہنمائی' : 'See all guides'}</Link>
          </div>
        ) : !article ? (
          <div className={c.skel} style={{ height: 320 }} />
        ) : (
          <>
            <span className={c.crumb}>{article.category}</span>
            <ArticleView article={article} lang={lang} />
            {related.length > 0 && (
              <section className={c.related}>
                <h2>{ur ? 'متعلقہ رہنمائی' : 'Related guides'}</h2>
                <div className={c.grid}>
                  {related.map((a) => (
                    <Link key={a.id} href={`/help/${a.slug}`} className={c.card} dir={ur && a.titleUr ? 'rtl' : undefined}>
                      <strong>{localized(a, lang).title}</strong>
                      {localized(a, lang).summary && <span>{localized(a, lang).summary}</span>}
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
      <footer className={c.foot}>
        <strong>{ur ? 'ابھی بھی مدد چاہیے؟' : 'Still need help?'}</strong>
        <Link href={supportHref(audienceOf(user))} className={c.cta}><i className="fa-solid fa-headset" /> {ur ? 'سپورٹ سے رابطہ' : 'Contact support'}</Link>
      </footer>
    </div>
  );
}
