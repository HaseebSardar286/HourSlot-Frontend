'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import Modal from '@/components/Modal';
import HelpMarkdown from '@/components/help/HelpMarkdown';
import { AUDIENCE_LABEL, type HelpArticle, type HelpAudience, type HelpTipRow, type HelpTour, type TourStep } from '@/lib/help';
import s from '@/components/workspace/tools.module.css';
import a from './admin-help.module.css';

type PageOption = { path: string; label: string };
type Tab = 'articles' | 'tours' | 'tips' | 'feedback';
type ArticleForm = Omit<HelpArticle, 'id' | 'helpfulYes' | 'helpfulNo' | 'audiences' | 'pagePaths'> & {
  id?: number;
  audiences: HelpAudience[];
  pagePaths: string[];
};

const ROLES = Object.keys(AUDIENCE_LABEL) as HelpAudience[];
const errText = (e: unknown, f: string) => (e as { message?: string })?.message || f;
const blankArticle = (): ArticleForm => ({
  slug: '', category: 'General', audiences: ['OWNER'], pagePaths: [], title: '', summary: '', body: '',
  titleUr: '', summaryUr: '', bodyUr: '', videoUrl: '', sortOrder: 100, published: true,
});

/** Super admin: every help guide, tour and tip in the app. */
export default function AdminHelpPage() {
  const [tab, setTab] = useState<Tab>('articles');
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [tours, setTours] = useState<HelpTour[]>([]);
  const [tips, setTips] = useState<HelpTipRow[]>([]);
  const [pages, setPages] = useState<PageOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState<HelpAudience | ''>('');
  const [article, setArticle] = useState<ArticleForm | null>(null);
  const [tour, setTour] = useState<(HelpTour & { isNew?: boolean; showAgain?: boolean }) | null>(null);
  const [tip, setTip] = useState<(HelpTipRow & { isNew?: boolean }) | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await apiFetch<{ articles: HelpArticle[]; tours: HelpTour[]; tips: HelpTipRow[]; pages: PageOption[] }>('/api/admin/help');
      setArticles(r.articles);
      setTours(r.tours);
      setTips(r.tips);
      setPages(r.pages);
      setError(null);
    } catch (e) {
      setError(errText(e, 'Could not load help content.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
  }, [load]);

  const done = (msg: string) => {
    setNotice(msg);
    setError(null);
    void load();
  };

  const shownArticles = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return articles.filter((x) => (!roleFilter || `,${x.audiences},`.includes(`,${roleFilter},`))
      && (!q || `${x.title} ${x.category} ${x.slug} ${x.pagePaths || ''}`.toLowerCase().includes(q)));
  }, [articles, filter, roleFilter]);

  const pageLabel = (path: string) => pages.find((p) => p.path === path.replace(/\*$/, ''))?.label || path;

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1>Help content</h1>
          <p>
            Every guide, tour and tip people see in the app. Guides appear in the <strong>?</strong> panel on the pages you choose
            and in the public <a href="/help" target="_blank" rel="noreferrer">Help Centre</a>. Changes show straight away.
          </p>
        </div>
        <div className={s.headActions}>
          {tab === 'articles' && <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setArticle(blankArticle())}><i className="fa-solid fa-plus" /> New guide</button>}
          {tab === 'tours' && <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setTour({ key: '', title: '', audiences: 'OWNER', pagePath: '/business/dashboard', steps: [{ selector: '[data-tour=help-button]', title: '', text: '' }], active: true, version: 1, isNew: true })}><i className="fa-solid fa-plus" /> New tour</button>}
          {tab === 'tips' && <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setTip({ key: '', label: '', pagePath: '', text: '', textUr: '', isNew: true })}><i className="fa-solid fa-plus" /> New tip</button>}
        </div>
      </header>

      {error && <div className={`${s.alert} ${s.alertErr}`} role="alert"><i className="fa-solid fa-circle-exclamation" /> {error}</div>}
      {notice && <div className={`${s.alert} ${s.alertOk}`} role="status"><i className="fa-solid fa-circle-check" /> {notice}</div>}

      <div className={s.tabs} role="tablist" aria-label="Help content">
        {([['articles', `Guides (${articles.length})`], ['tours', `Tours (${tours.length})`], ['tips', `Field tips (${tips.length})`], ['feedback', 'Feedback']] as [Tab, string][]).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? s.tabOn : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {loading ? (
        <div className={s.panel}><div className={s.panelBody}>{[0, 1, 2].map((i) => <div key={i} className={s.skel} style={{ height: 56 }} />)}</div></div>
      ) : tab === 'articles' ? (
        <section className={s.panel}>
          <div className={s.toolbar} style={{ gap: 10 }}>
            <input className={s.input} style={{ maxWidth: 320 }} placeholder="Search guides, pages or categories" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <select className={s.select} style={{ maxWidth: 200 }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as HelpAudience | '')}>
              <option value="">All readers</option>
              {ROLES.map((r) => <option key={r} value={r}>{AUDIENCE_LABEL[r]}</option>)}
            </select>
          </div>
          <div className={a.tableWrap}>
            <table className={a.table}>
              <thead><tr><th>Guide</th><th>Readers</th><th>Shows on pages</th><th>Urdu</th><th>Helpful</th><th /></tr></thead>
              <tbody>
                {shownArticles.map((x) => (
                  <tr key={x.id} className={x.published ? '' : a.rowOff}>
                    <td>
                      <strong>{x.title}</strong>
                      <small>{x.category} · /help/{x.slug}{x.published ? '' : ' · Hidden'}{x.videoUrl ? ' · Video' : ''}</small>
                    </td>
                    <td><div className={a.chips}>{x.audiences.split(',').map((r) => <span key={r} className={a.chip}>{AUDIENCE_LABEL[r as HelpAudience] || r}</span>)}</div></td>
                    <td><div className={a.chips}>{(x.pagePaths || '').split(',').filter(Boolean).map((p) => <span key={p} className={a.pageChip} title={p}>{pageLabel(p)}{p.endsWith('*') ? ' +' : ''}</span>)}{!x.pagePaths && <span className={a.dim}>Help Centre only</span>}</div></td>
                    <td>{x.bodyUr ? <i className={`fa-solid fa-check ${a.yes}`} /> : <span className={a.dim}>—</span>}</td>
                    <td>{x.helpfulYes + x.helpfulNo === 0 ? <span className={a.dim}>—</span> : `${Math.round((x.helpfulYes / (x.helpfulYes + x.helpfulNo)) * 100)}% of ${x.helpfulYes + x.helpfulNo}`}</td>
                    <td className={a.actions}>
                      <a className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} href={`/help/${x.slug}`} target="_blank" rel="noreferrer">View</a>
                      <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => setArticle({ ...x, audiences: x.audiences.split(',') as HelpAudience[], pagePaths: (x.pagePaths || '').split(',').filter(Boolean), summary: x.summary || '', titleUr: x.titleUr || '', summaryUr: x.summaryUr || '', bodyUr: x.bodyUr || '', videoUrl: x.videoUrl || '' })}>Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'tours' ? (
        <section className={s.panel}>
          <div className={a.tableWrap}>
            <table className={a.table}>
              <thead><tr><th>Tour</th><th>Readers</th><th>Page</th><th>Steps</th><th>Status</th><th /></tr></thead>
              <tbody>
                {tours.map((t) => (
                  <tr key={t.key} className={t.active ? '' : a.rowOff}>
                    <td><strong>{t.title}</strong><small>{t.key} · version {t.version}</small></td>
                    <td><div className={a.chips}>{t.audiences.split(',').map((r) => <span key={r} className={a.chip}>{AUDIENCE_LABEL[r as HelpAudience] || r}</span>)}</div></td>
                    <td><span className={a.pageChip}>{pageLabel(t.pagePath)}</span></td>
                    <td>{t.steps.length}</td>
                    <td>{t.active ? <span className={`${s.chip} ${s.chipGreen}`}>On</span> : <span className={`${s.chip} ${s.chipSlate}`}>Off</span>}</td>
                    <td className={a.actions}><button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => setTour({ ...t, steps: t.steps.map((x) => ({ ...x })) })}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={s.hint} style={{ padding: '0 16px 14px' }}>
            A tour runs once for each person the first time they open its page; they can replay it from the ? panel. Each step
            points at a marked spot on the page (for example <code>[data-tour=sidebar]</code>); steps whose spot isn&apos;t on the page are skipped.
          </p>
        </section>
      ) : tab === 'tips' ? (
        <section className={s.panel}>
          <div className={a.tableWrap}>
            <table className={a.table}>
              <thead><tr><th>Tip</th><th>Page</th><th>Text</th><th /></tr></thead>
              <tbody>
                {tips.map((t) => (
                  <tr key={t.key}>
                    <td><strong>{t.label}</strong><small>{t.key}</small></td>
                    <td>{t.pagePath ? <span className={a.pageChip}>{pageLabel(t.pagePath)}</span> : <span className={a.dim}>—</span>}</td>
                    <td className={a.tipText}>{t.text}{t.textUr && <small dir="rtl">{t.textUr}</small>}</td>
                    <td className={a.actions}><button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => setTip({ ...t, pagePath: t.pagePath || '', textUr: t.textUr || '' })}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={s.hint} style={{ padding: '0 16px 14px' }}>
            Tips are the ⓘ next to field names. Each is placed on a page by its code (for example <code>service.duration</code>); edit the
            text here at any time. A new code needs a developer to place it on a page once.
          </p>
        </section>
      ) : (
        <FeedbackTab articles={articles} onEdit={(x) => { setTab('articles'); setArticle({ ...x, audiences: x.audiences.split(',') as HelpAudience[], pagePaths: (x.pagePaths || '').split(',').filter(Boolean), summary: x.summary || '', titleUr: x.titleUr || '', summaryUr: x.summaryUr || '', bodyUr: x.bodyUr || '', videoUrl: x.videoUrl || '' }); }}
          onReset={async (id) => { await apiFetch(`/api/admin/help/articles/${id}/reset-feedback`, { method: 'POST' }); done('Feedback reset.'); }} />
      )}

      {article && <ArticleEditor value={article} pages={pages} onClose={() => setArticle(null)} onError={setError}
        onSaved={(msg) => { setArticle(null); done(msg); }} />}
      {tour && <TourEditor value={tour} pages={pages} onClose={() => setTour(null)} onError={setError}
        onSaved={(msg) => { setTour(null); done(msg); }} />}
      {tip && <TipEditor value={tip} pages={pages} onClose={() => setTip(null)} onError={setError}
        onSaved={(msg) => { setTip(null); done(msg); }} />}
    </div>
  );
}

// ======================================================================== feedback

function FeedbackTab({ articles, onEdit, onReset }: { articles: HelpArticle[]; onEdit: (a: HelpArticle) => void; onReset: (id: number) => void }) {
  const rows = [...articles].filter((x) => x.helpfulYes + x.helpfulNo > 0)
    .sort((x, y) => (x.helpfulYes / (x.helpfulYes + x.helpfulNo)) - (y.helpfulYes / (y.helpfulYes + y.helpfulNo)));
  return (
    <section className={s.panel}>
      <div className={s.panelHead}><div className={s.panelHeadText}><h2>What readers think</h2><p>Guides with the most &ldquo;No&rdquo; votes first: improve those.</p></div></div>
      {rows.length === 0 ? <div className={s.empty} style={{ padding: 32 }}>No votes yet.</div> : (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead><tr><th>Guide</th><th>Helpful</th><th>Yes</th><th>No</th><th /></tr></thead>
            <tbody>
              {rows.map((x) => {
                const pct = Math.round((x.helpfulYes / (x.helpfulYes + x.helpfulNo)) * 100);
                return (
                  <tr key={x.id}>
                    <td><strong>{x.title}</strong></td>
                    <td><div className={a.bar}><span style={{ width: `${pct}%`, background: pct < 60 ? '#dc2626' : pct < 80 ? '#f59e0b' : '#16a34a' }} /></div><small>{pct}%</small></td>
                    <td>{x.helpfulYes}</td>
                    <td>{x.helpfulNo}</td>
                    <td className={a.actions}>
                      <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => onEdit(x)}>Improve</button>
                      <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} onClick={() => window.confirm('Reset the votes for this guide?') && onReset(x.id)}>Reset</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ======================================================================== article editor

function ArticleEditor({ value, pages, onClose, onSaved, onError }: {
  value: ArticleForm; pages: PageOption[]; onClose: () => void; onSaved: (msg: string) => void; onError: (m: string) => void;
}) {
  const [f, setF] = useState<ArticleForm>(value);
  const [lang, setLang] = useState<'en' | 'ur'>('en');
  const [busy, setBusy] = useState(false);
  const [pagePick, setPagePick] = useState('');
  const [withSub, setWithSub] = useState(true);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const bodyKey = lang === 'ur' ? 'bodyUr' : 'body';

  function insert(snippet: string) {
    const el = bodyRef.current;
    const text = (f[bodyKey] as string) || '';
    const at = el ? el.selectionStart : text.length;
    const next = text.slice(0, at) + snippet + text.slice(at);
    setF({ ...f, [bodyKey]: next });
    requestAnimationFrame(() => { if (el) { el.focus(); el.selectionStart = el.selectionEnd = at + snippet.length; } });
  }

  async function upload(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      const data = new FormData();
      data.append('file', file);
      const r = await apiFetch<{ url: string }>('/api/admin/help/images', { method: 'POST', body: data });
      insert(`\n![${file.name.replace(/\.[^.]+$/, '')}](${r.url})\n`);
    } catch (e) {
      onError(errText(e, 'Could not upload the picture.'));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      const body = { ...f, audiences: f.audiences, pagePaths: f.pagePaths };
      if (f.id) await apiFetch(`/api/admin/help/articles/${f.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await apiFetch('/api/admin/help/articles', { method: 'POST', body: JSON.stringify(body) });
      onSaved(`"${f.title}" saved.`);
    } catch (e) {
      onError(errText(e, 'Could not save the guide.'));
      setBusy(false);
    }
  }

  async function remove() {
    if (!f.id || !window.confirm(`Delete "${f.title}"? This can't be undone. (To just hide it, untick "Published".)`)) return;
    try {
      await apiFetch(`/api/admin/help/articles/${f.id}`, { method: 'DELETE' });
      onSaved(`"${f.title}" deleted.`);
    } catch (e) {
      onError(errText(e, 'Could not delete.'));
    }
  }

  const toggleRole = (r: HelpAudience) => setF({ ...f, audiences: f.audiences.includes(r) ? f.audiences.filter((x) => x !== r) : [...f.audiences, r] });

  return (
    <Modal open wide title={f.id ? `Edit guide: ${value.title}` : 'New guide'} onClose={onClose}
      footer={
        <div className={s.btnRow} style={{ width: '100%' }}>
          {f.id && <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ marginRight: 'auto', color: '#b91c1c' }} onClick={remove}>Delete</button>}
          <label className={a.check} style={{ marginRight: f.id ? 0 : 'auto' }}><input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} /> Published</label>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={onClose}>Cancel</button>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy || !f.title.trim() || !f.body.trim() || f.audiences.length === 0} onClick={save}>{busy ? 'Saving…' : 'Save guide'}</button>
        </div>
      }>
      <div className={a.editor}>
        <div className={a.editCol}>
          <div className={s.fieldGrid}>
            <label className={s.field}><span className={s.label}>Category</span>
              <input className={s.input} list="help-categories" value={f.category} maxLength={60} onChange={(e) => setF({ ...f, category: e.target.value })} />
              <datalist id="help-categories">{['Getting started', 'Daily work', 'Money', 'Growing', 'For staff', 'Booking', 'Help'].map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label className={s.field}><span className={s.label}>Link</span>
              <input className={s.input} value={f.slug} placeholder="made from the title" onChange={(e) => setF({ ...f, slug: e.target.value })} />
              <span className={s.hint}>/help/{f.slug || '…'}</span>
            </label>
          </div>

          <div className={s.field}><span className={s.label}>Who reads it</span>
            <div className={a.roleRow}>{ROLES.map((r) => <label key={r} className={a.check}><input type="checkbox" checked={f.audiences.includes(r)} onChange={() => toggleRole(r)} /> {AUDIENCE_LABEL[r]}</label>)}</div>
          </div>

          <div className={s.field}><span className={s.label}>Show in the ? panel on these pages</span>
            <div className={a.chips} style={{ marginBottom: 6 }}>
              {f.pagePaths.length === 0 && <span className={a.dim}>None: Help Centre and search only.</span>}
              {f.pagePaths.map((p) => (
                <span key={p} className={a.pageChip}>{pages.find((x) => x.path === p.replace(/\*$/, ''))?.label || p}{p.endsWith('*') ? ' + sub-pages' : ''}
                  <button type="button" aria-label={`Remove ${p}`} onClick={() => setF({ ...f, pagePaths: f.pagePaths.filter((x) => x !== p) })}>×</button>
                </span>
              ))}
            </div>
            <div className={a.pickRow}>
              <select className={s.select} value={pagePick} onChange={(e) => setPagePick(e.target.value)}>
                <option value="">Add a page…</option>
                {pages.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}
              </select>
              <label className={a.check}><input type="checkbox" checked={withSub} onChange={(e) => setWithSub(e.target.checked)} /> and its sub-pages</label>
              <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} disabled={!pagePick}
                onClick={() => { const p = pagePick + (withSub ? '*' : ''); if (!f.pagePaths.includes(p)) setF({ ...f, pagePaths: [...f.pagePaths, p] }); setPagePick(''); }}>Add</button>
            </div>
          </div>

          <div className={a.langTabs} role="tablist">
            <button type="button" role="tab" aria-selected={lang === 'en'} className={lang === 'en' ? a.langOn : ''} onClick={() => setLang('en')}>English</button>
            <button type="button" role="tab" aria-selected={lang === 'ur'} className={lang === 'ur' ? a.langOn : ''} onClick={() => setLang('ur')}>اردو (Urdu){f.bodyUr ? ' ✓' : ''}</button>
          </div>

          {lang === 'en' ? (
            <>
              <label className={s.field}><span className={s.label}>Title</span><input className={s.input} value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder='Write it as the question people ask, e.g. "How do I cancel a booking?"' /></label>
              <label className={s.field}><span className={s.label}>One-line summary</span><input className={s.input} value={f.summary || ''} maxLength={300} onChange={(e) => setF({ ...f, summary: e.target.value })} /></label>
            </>
          ) : (
            <>
              <label className={s.field}><span className={s.label}>عنوان (Title in Urdu)</span><input className={s.input} dir="rtl" value={f.titleUr || ''} maxLength={200} onChange={(e) => setF({ ...f, titleUr: e.target.value })} /></label>
              <label className={s.field}><span className={s.label}>خلاصہ (Summary in Urdu)</span><input className={s.input} dir="rtl" value={f.summaryUr || ''} maxLength={400} onChange={(e) => setF({ ...f, summaryUr: e.target.value })} /></label>
            </>
          )}

          <div className={s.field}>
            <span className={s.label}>{lang === 'ur' ? 'متن (Text in Urdu, optional: English shows if empty)' : 'Text'}</span>
            <div className={a.toolbar}>
              <button type="button" onClick={() => insert('\n## Heading\n')} title="Heading"><i className="fa-solid fa-heading" /></button>
              <button type="button" onClick={() => insert('\n1. First step\n2. Second step\n')} title="Numbered steps"><i className="fa-solid fa-list-ol" /></button>
              <button type="button" onClick={() => insert('\n- Point\n')} title="Bullet points"><i className="fa-solid fa-list-ul" /></button>
              <button type="button" onClick={() => insert('**bold**')} title="Bold"><i className="fa-solid fa-bold" /></button>
              <button type="button" onClick={() => insert('\n> Tip: \n')} title="Tip box"><i className="fa-solid fa-lightbulb" /></button>
              <button type="button" onClick={() => insert('[link text](/help/another-guide)')} title="Link"><i className="fa-solid fa-link" /></button>
              <button type="button" onClick={() => fileRef.current?.click()} title="Picture" disabled={busy}><i className="fa-solid fa-image" /></button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void upload(e.target.files?.[0] || null); e.target.value = ''; }} />
            </div>
            <textarea ref={bodyRef} className={`${s.textarea} ${a.bodyBox}`} dir={lang === 'ur' ? 'rtl' : undefined} rows={14}
              value={(f[bodyKey] as string) || ''} onChange={(e) => setF({ ...f, [bodyKey]: e.target.value })} />
          </div>

          <div className={s.fieldGrid}>
            <label className={s.field}><span className={s.label}>Video link (optional)</span><input className={s.input} value={f.videoUrl || ''} placeholder="https://youtu.be/…" onChange={(e) => setF({ ...f, videoUrl: e.target.value })} /><span className={s.hint}>YouTube links play inside the guide.</span></label>
            <label className={s.field}><span className={s.label}>Order</span><input className={s.input} type="number" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: Number(e.target.value) })} /><span className={s.hint}>Lower shows first.</span></label>
          </div>
        </div>

        <div className={a.previewCol}>
          <span className={s.label}>Preview ({lang === 'ur' ? 'Urdu' : 'English'})</span>
          <div className={a.preview}>
            <h3 dir={lang === 'ur' ? 'rtl' : undefined}>{(lang === 'ur' ? f.titleUr : f.title) || f.title || 'Untitled guide'}</h3>
            {(lang === 'ur' ? f.summaryUr : f.summary) && <p className={a.previewSummary} dir={lang === 'ur' ? 'rtl' : undefined}>{lang === 'ur' ? f.summaryUr : f.summary}</p>}
            <HelpMarkdown text={(lang === 'ur' ? f.bodyUr : f.body) || (lang === 'ur' ? '' : '')} rtl={lang === 'ur'} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ======================================================================== tour editor

function TourEditor({ value, pages, onClose, onSaved, onError }: {
  value: HelpTour & { isNew?: boolean; showAgain?: boolean }; pages: PageOption[]; onClose: () => void; onSaved: (m: string) => void; onError: (m: string) => void;
}) {
  const [t, setT] = useState(value);
  const [busy, setBusy] = useState(false);
  const setStep = (i: number, patch: Partial<TourStep>) => setT({ ...t, steps: t.steps.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const move = (i: number, d: number) => {
    const steps = [...t.steps];
    const [x] = steps.splice(i, 1);
    steps.splice(i + d, 0, x);
    setT({ ...t, steps });
  };
  const roles = t.audiences.split(',').filter(Boolean) as HelpAudience[];

  async function save() {
    setBusy(true);
    try {
      const body = { ...t, audiences: roles };
      if (t.isNew) await apiFetch('/api/admin/help/tours', { method: 'POST', body: JSON.stringify(body) });
      else await apiFetch(`/api/admin/help/tours/${t.key}`, { method: 'PUT', body: JSON.stringify(body) });
      onSaved(`Tour "${t.title}" saved.`);
    } catch (e) {
      onError(errText(e, 'Could not save the tour.'));
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete the tour "${t.title}"?`)) return;
    await apiFetch(`/api/admin/help/tours/${t.key}`, { method: 'DELETE' });
    onSaved('Tour deleted.');
  }

  return (
    <Modal open wide title={t.isNew ? 'New tour' : `Edit tour: ${value.title}`} onClose={onClose}
      footer={
        <div className={s.btnRow} style={{ width: '100%' }}>
          {!t.isNew && <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ marginRight: 'auto', color: '#b91c1c' }} onClick={remove}>Delete</button>}
          {!t.isNew && <label className={a.check}><input type="checkbox" checked={!!t.showAgain} onChange={(e) => setT({ ...t, showAgain: e.target.checked })} /> Show again to everyone</label>}
          <label className={a.check}><input type="checkbox" checked={t.active} onChange={(e) => setT({ ...t, active: e.target.checked })} /> On</label>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={onClose}>Cancel</button>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy || !t.title.trim() || roles.length === 0 || (t.isNew && !t.key.trim())} onClick={save}>{busy ? 'Saving…' : 'Save tour'}</button>
        </div>
      }>
      <div className={s.fieldGrid}>
        <label className={s.field}><span className={s.label}>Name</span><input className={s.input} value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} /></label>
        <label className={s.field}><span className={s.label}>Code</span><input className={s.input} value={t.key} disabled={!t.isNew} onChange={(e) => setT({ ...t, key: e.target.value })} placeholder="e.g. owner-bookings" /></label>
        <label className={s.field}><span className={s.label}>Page</span>
          <select className={s.select} value={t.pagePath} onChange={(e) => setT({ ...t, pagePath: e.target.value })}>
            {!pages.some((p) => p.path === t.pagePath) && <option value={t.pagePath}>{t.pagePath}</option>}
            {pages.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}
          </select>
        </label>
        <div className={s.field}><span className={s.label}>Who sees it</span>
          <div className={a.roleRow}>{ROLES.map((r) => (
            <label key={r} className={a.check}><input type="checkbox" checked={roles.includes(r)}
              onChange={() => setT({ ...t, audiences: (roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]).join(',') })} /> {AUDIENCE_LABEL[r]}</label>
          ))}</div>
        </div>
      </div>

      <div className={a.steps}>
        {t.steps.map((st, i) => (
          <div key={i} className={a.step}>
            <div className={a.stepHead}>
              <strong>Step {i + 1}</strong>
              <div className={s.btnRow}>
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><i className="fa-solid fa-arrow-up" /></button>
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} disabled={i === t.steps.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><i className="fa-solid fa-arrow-down" /></button>
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} disabled={t.steps.length === 1} onClick={() => setT({ ...t, steps: t.steps.filter((_, n) => n !== i) })} aria-label="Remove step"><i className="fa-solid fa-trash" /></button>
              </div>
            </div>
            <div className={s.fieldGrid}>
              <label className={s.field}><span className={s.label}>Title</span><input className={s.input} value={st.title} onChange={(e) => setStep(i, { title: e.target.value })} /></label>
              <label className={s.field}><span className={s.label}>عنوان (Urdu)</span><input className={s.input} dir="rtl" value={st.titleUr || ''} onChange={(e) => setStep(i, { titleUr: e.target.value })} /></label>
              <label className={s.field}><span className={s.label}>Text</span><textarea className={s.textarea} rows={2} value={st.text} onChange={(e) => setStep(i, { text: e.target.value })} /></label>
              <label className={s.field}><span className={s.label}>متن (Urdu)</span><textarea className={s.textarea} dir="rtl" rows={2} value={st.textUr || ''} onChange={(e) => setStep(i, { textUr: e.target.value })} /></label>
              <label className={`${s.field} ${s.fieldFull}`}><span className={s.label}>Points at</span>
                <input className={s.input} list="tour-spots" value={st.selector} onChange={(e) => setStep(i, { selector: e.target.value })} />
                <span className={s.hint}>Marked spots: the menu, notifications, the ? button and the setup checklist. Developers can mark more.</span>
              </label>
            </div>
          </div>
        ))}
        <datalist id="tour-spots">
          <option value="[data-tour=sidebar]">Side menu</option>
          <option value="[data-tour=notifications]">Notifications bell</option>
          <option value="[data-tour=help-button]">The ? button</option>
          <option value="[data-tour=setup-checklist]">Setup checklist (owner home)</option>
        </datalist>
        <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setT({ ...t, steps: [...t.steps, { selector: '[data-tour=help-button]', title: '', text: '' }] })}><i className="fa-solid fa-plus" /> Add step</button>
      </div>
    </Modal>
  );
}

// ======================================================================== tip editor

function TipEditor({ value, pages, onClose, onSaved, onError }: {
  value: HelpTipRow & { isNew?: boolean }; pages: PageOption[]; onClose: () => void; onSaved: (m: string) => void; onError: (m: string) => void;
}) {
  const [t, setT] = useState(value);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      if (t.isNew) await apiFetch('/api/admin/help/tips', { method: 'POST', body: JSON.stringify(t) });
      else await apiFetch(`/api/admin/help/tips/${t.key}`, { method: 'PUT', body: JSON.stringify(t) });
      onSaved(`Tip "${t.label}" saved.`);
    } catch (e) {
      onError(errText(e, 'Could not save the tip.'));
      setBusy(false);
    }
  }
  async function remove() {
    if (!window.confirm(`Delete the tip "${t.label}"? The ⓘ disappears from its field.`)) return;
    await apiFetch(`/api/admin/help/tips/${t.key}`, { method: 'DELETE' });
    onSaved('Tip deleted.');
  }
  return (
    <Modal open title={t.isNew ? 'New tip' : `Edit tip: ${value.label}`} onClose={onClose}
      footer={
        <div className={s.btnRow} style={{ width: '100%' }}>
          {!t.isNew && <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ marginRight: 'auto', color: '#b91c1c' }} onClick={remove}>Delete</button>}
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={onClose}>Cancel</button>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={busy || !t.label.trim() || !t.text.trim() || (t.isNew && !t.key.trim())} onClick={save}>{busy ? 'Saving…' : 'Save tip'}</button>
        </div>
      }>
      <div className={s.fieldGrid}>
        <label className={s.field}><span className={s.label}>Name</span><input className={s.input} value={t.label} onChange={(e) => setT({ ...t, label: e.target.value })} /></label>
        <label className={s.field}><span className={s.label}>Code</span><input className={s.input} value={t.key} disabled={!t.isNew} onChange={(e) => setT({ ...t, key: e.target.value })} placeholder="e.g. service.duration" /></label>
        <label className={`${s.field} ${s.fieldFull}`}><span className={s.label}>Page (for your reference)</span>
          <select className={s.select} value={t.pagePath || ''} onChange={(e) => setT({ ...t, pagePath: e.target.value })}>
            <option value="">—</option>
            {pages.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}
          </select>
        </label>
        <label className={`${s.field} ${s.fieldFull}`}><span className={s.label}>Text</span><textarea className={s.textarea} rows={3} maxLength={500} value={t.text} onChange={(e) => setT({ ...t, text: e.target.value })} /></label>
        <label className={`${s.field} ${s.fieldFull}`}><span className={s.label}>متن (Urdu)</span><textarea className={s.textarea} dir="rtl" rows={3} maxLength={700} value={t.textUr || ''} onChange={(e) => setT({ ...t, textUr: e.target.value })} /></label>
      </div>
    </Modal>
  );
}
