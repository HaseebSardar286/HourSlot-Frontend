'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { localized, type HelpArticle, type HelpLang } from '@/lib/help';
import HelpMarkdown from './HelpMarkdown';
import h from './help.module.css';

/** youtube.com/watch?v=ID or youtu.be/ID → privacy-friendly embed address; other links stay links. */
function youtubeEmbed(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}

/** One help article: video, steps and "Was this helpful?". */
export default function ArticleView({ article, lang, compact = false }: { article: HelpArticle; lang: HelpLang; compact?: boolean }) {
  const t = localized(article, lang);
  const [voted, setVoted] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem(`duemet_help_vote_${article.slug}`);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore an earlier vote on this device
      setVoted(v === 'yes' ? true : v === 'no' ? false : null);
    } catch {
      /* ignore */
    }
  }, [article.slug]);

  async function vote(helpful: boolean) {
    setVoted(helpful);
    try {
      localStorage.setItem(`duemet_help_vote_${article.slug}`, helpful ? 'yes' : 'no');
      await apiFetch(`/api/public/help/articles/${article.slug}/feedback`, { method: 'POST', body: JSON.stringify({ helpful }), skipAuth: true });
    } catch {
      /* a lost vote is fine */
    }
  }

  const embed = article.videoUrl ? youtubeEmbed(article.videoUrl) : null;
  const ur = lang === 'ur';

  return (
    <article className={compact ? h.articleCompact : h.article}>
      {!compact && <h1 className={h.articleTitle} dir={ur && article.titleUr ? 'rtl' : undefined}>{t.title}</h1>}
      {t.summary && <p className={h.articleSummary} dir={ur && article.summaryUr ? 'rtl' : undefined}>{t.summary}</p>}
      {ur && !article.bodyUr && <p className={h.noUrdu}>اردو ترجمہ ابھی دستیاب نہیں۔ Urdu isn&apos;t available for this guide yet.</p>}
      {article.videoUrl && (embed ? (
        <div className={h.video}>
          <iframe src={embed} title={`Video: ${article.title}`} allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
        </div>
      ) : (
        <a className={h.videoLink} href={article.videoUrl} target="_blank" rel="noopener noreferrer"><i className="fa-solid fa-circle-play" /> Watch the video</a>
      ))}
      <HelpMarkdown text={t.body} rtl={t.isUrdu} />
      <div className={h.feedback}>
        {voted === null ? (
          <>
            <span>{ur ? 'کیا یہ مددگار تھا؟' : 'Was this helpful?'}</span>
            <button type="button" onClick={() => vote(true)}><i className="fa-regular fa-thumbs-up" /> {ur ? 'ہاں' : 'Yes'}</button>
            <button type="button" onClick={() => vote(false)}><i className="fa-regular fa-thumbs-down" /> {ur ? 'نہیں' : 'No'}</button>
          </>
        ) : (
          <span>{voted ? (ur ? 'شکریہ!' : 'Thanks for letting us know!') : (ur ? 'شکریہ، ہم اسے بہتر بنائیں گے۔' : 'Thanks. We’ll improve this guide.')}</span>
        )}
      </div>
    </article>
  );
}
