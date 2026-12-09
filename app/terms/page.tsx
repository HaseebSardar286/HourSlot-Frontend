import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { CONTACT_EMAIL } from '@/components/legal/LegalPage';
import s from '@/components/legal/legal.module.css';

export const metadata: Metadata = {
  title: 'Terms of use | Duemet',
  description: 'The rules for using Duemet as a customer, business or independent professional.',
};

export default function TermsPage() {
  return (
    <LegalPage current="terms">
      <h1>Terms of use</h1>
      <p className={s.updated}>Last updated: 8 December 2026</p>

      <p>
        By creating an account or using Duemet on the web or in our apps, you agree to these terms. If you use Duemet
        for a business, you agree on behalf of that business.
      </p>

      <h2>What Duemet is</h2>
      <p>
        Duemet is a booking platform. Businesses and independent professionals list their services; customers book them.
        The service itself is provided by the business, not by Duemet, and the agreement for that service is between you
        and the business.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give accurate details and keep your password private. You are responsible for activity on your account.</li>
        <li>You must be at least 13 years old, or the age required where you live.</li>
        <li>You can delete your account at any time: <Link href="/delete-account">Delete your account</Link>.</li>
      </ul>

      <h2>Bookings, cancellations and payments</h2>
      <ul>
        <li>Each business sets its own prices, cancellation window, fees and no-show rules, shown before you book.</li>
        <li>Payments are made directly to the business (cash, bank, wallet). Duemet records them but does not hold your money.</li>
        <li>Please cancel bookings you can&apos;t attend so the slot can go to someone else.</li>
      </ul>

      <h2>For businesses and professionals</h2>
      <ul>
        <li>Keep your listing, prices and availability accurate and honour the bookings you accept.</li>
        <li>Only upload content and documents you have the right to use. Verification documents must be genuine.</li>
        <li>Plan fees are listed on the pricing page and are paid to Duemet as described there.</li>
        <li>Use customer details only to serve those customers, and follow applicable privacy law.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>
        Don&apos;t post anything illegal, hateful, misleading or that infringes others&apos; rights; don&apos;t write fake
        reviews; don&apos;t try to break, overload or scrape Duemet. We may remove content or suspend accounts that do.
      </p>

      <h2>Liability</h2>
      <p>
        Duemet is provided &quot;as is&quot;. We work to keep it available and accurate but can&apos;t guarantee it will
        always be. To the extent the law allows, Duemet is not liable for the services businesses provide or for indirect
        losses. Nothing here limits rights you have under consumer law.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. We will change the date above and tell you about important changes.</p>

      <h2>Contact</h2>
      <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
    </LegalPage>
  );
}
