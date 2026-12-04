'use client';

import { useEffect, useId, useState } from 'react';
import { loadTips, useHelpLang, type HelpTipRow } from '@/lib/help';
import h from './help.module.css';

/**
 * A small ⓘ next to a field label. The text comes from Admin → Help content → Tips (by its code), so admins can
 * change it without touching the page. Shows nothing if the tip was deleted.
 */
export default function HelpTip({ tip }: { tip: string }) {
  const [row, setRow] = useState<HelpTipRow | null>(null);
  const [open, setOpen] = useState(false);
  const [lang] = useHelpLang();
  const id = useId();

  useEffect(() => {
    let gone = false;
    loadTips().then((tips) => { if (!gone) setRow(tips.find((t) => t.key === tip) || null); });
    return () => { gone = true; };
  }, [tip]);

  if (!row) return null;
  const text = (lang === 'ur' && row.textUr) || row.text;
  return (
    <span className={h.tipWrap}>
      <button type="button" className={h.tipBtn} aria-label={`About: ${row.label}`} aria-describedby={open ? id : undefined}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }}
        onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onBlur={() => setOpen(false)}>
        <i className="fa-solid fa-circle-info" />
      </button>
      {open && <span id={id} role="tooltip" className={h.tipBubble} dir={lang === 'ur' && row.textUr ? 'rtl' : undefined}>{text}</span>}
    </span>
  );
}
