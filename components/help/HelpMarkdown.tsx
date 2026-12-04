'use client';

import React from 'react';
import h from './help.module.css';

/**
 * Renders help article text. Supported: "## heading", "1. step", "- bullet", "> tip box", **bold**,
 * ![alt](url) picture and [text](url) link. Text is never treated as HTML, so content can't inject markup.
 */
export default function HelpMarkdown({ text, rtl = false }: { text: string; rtl?: boolean }) {
  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(<h3 key={key++} className={h.mdHeading}>{inline(line.slice(3))}</h3>);
      i++;
      continue;
    }
    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) items.push(lines[i++].replace(/^\d+\.\s/, ''));
      blocks.push(
        <ol key={key++} className={h.mdSteps}>
          {items.map((it, n) => <li key={n}><span className={h.stepNo}>{n + 1}</span><span>{inline(it)}</span></li>)}
        </ol>,
      );
      continue;
    }
    if (line.startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith('- ')) items.push(lines[i++].slice(2));
      blocks.push(<ul key={key++} className={h.mdList}>{items.map((it, n) => <li key={n}>{inline(it)}</li>)}</ul>);
      continue;
    }
    if (line.startsWith('> ')) {
      const parts: string[] = [];
      while (i < lines.length && lines[i].startsWith('> ')) parts.push(lines[i++].slice(2));
      blocks.push(
        <div key={key++} className={h.mdTip}>
          <i className="fa-solid fa-lightbulb" aria-hidden />
          <span>{inline(parts.join(' '))}</span>
        </div>,
      );
      continue;
    }
    const img = line.trim().match(/^!\[([^\]]*)\]\((\S+?)\)$/);
    if (img && safeUrl(img[2])) {
      // eslint-disable-next-line @next/next/no-img-element
      blocks.push(<img key={key++} className={h.mdImage} src={img[2]} alt={img[1]} loading="lazy" />);
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(## |\d+\.\s|- |> )/.test(lines[i])) para.push(lines[i++]);
    blocks.push(<p key={key++} className={h.mdPara}>{inline(para.join(' '))}</p>);
  }

  return <div className={h.md} dir={rtl ? 'rtl' : undefined} lang={rtl ? 'ur' : undefined}>{blocks}</div>;
}

function safeUrl(url: string) {
  return /^(https:\/\/|\/(?!\/))/.test(url);
}

/** **bold**, [text](url) links and inline pictures inside a line. */
function inline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*([^*]+)\*\*)|(!?\[([^\]]+)\]\((\S+?)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[2]) {
      out.push(<strong key={k++}>{m[2]}</strong>);
    } else if (m[3] && safeUrl(m[5])) {
      if (m[3].startsWith('!')) {
        // eslint-disable-next-line @next/next/no-img-element
        out.push(<img key={k++} className={h.mdImage} src={m[5]} alt={m[4]} loading="lazy" />);
      } else {
        const external = m[5].startsWith('https://');
        out.push(<a key={k++} href={m[5]} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{m[4]}</a>);
      }
    } else {
      out.push(m[0]);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
