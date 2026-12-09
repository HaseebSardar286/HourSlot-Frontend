import Link from 'next/link';
import type { ReactNode } from 'react';
import s from './legal.module.css';

export const CONTACT_EMAIL = 'duemet.info@gmail.com';

/** Shell for the public legal pages (privacy, terms, account deletion). App and Play / App Store listings link here. */
export default function LegalPage({ current, children }: { current: 'privacy' | 'terms' | 'delete'; children: ReactNode }) {
  return (
    <div className={s.page}>
      <header className={s.top}>
        <Link href="/" className={s.brand}>
          <i className="fa-solid fa-calendar-check" /> Duemet
        </Link>
        <nav className={s.topLinks} aria-label="Legal">
          <Link href="/privacy" aria-current={current === 'privacy' ? 'page' : undefined}>Privacy</Link>
          <Link href="/terms" aria-current={current === 'terms' ? 'page' : undefined}>Terms</Link>
          <Link href="/help">Help</Link>
        </nav>
      </header>
      <main className={s.main}>{children}</main>
      <footer className={s.foot}>
        <span>© {new Date().getFullYear()} Duemet</span>
        <Link href="/privacy">Privacy policy</Link>
        <Link href="/terms">Terms of use</Link>
        <Link href="/delete-account">Delete your account</Link>
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </footer>
    </div>
  );
}
