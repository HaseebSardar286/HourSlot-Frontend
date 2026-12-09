import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { CONTACT_EMAIL } from '@/components/legal/LegalPage';
import s from '@/components/legal/legal.module.css';

export const metadata: Metadata = {
  title: 'Privacy policy | Duemet',
  description: 'What Duemet collects, why, who it is shared with and how to delete your data.',
};

export default function PrivacyPage() {
  return (
    <LegalPage current="privacy">
      <h1>Privacy policy</h1>
      <p className={s.updated}>Last updated: 8 December 2026</p>

      <p>
        Duemet (&quot;we&quot;) helps people find and book local businesses and independent professionals, and helps
        those businesses run their bookings. This policy explains what we collect on the Duemet website, why, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> name, email address, phone number and password (stored only as a secure hash).</li>
        <li><strong>Bookings and requests:</strong> the services you book, dates and times, notes you add, quotes, payments you record and reviews you write.</li>
        <li><strong>Location:</strong> only when you allow it, to show businesses near you (&quot;Near me&quot;) or to place a business on the map. Addresses you save for home visits.</li>
        <li><strong>Photos and documents:</strong> pictures you upload (profile, business, gallery, community posts) and verification documents businesses send us.</li>
        <li><strong>Business data:</strong> for businesses and professionals: listing details, staff, schedules, prices and payout details they enter.</li>
        <li><strong>Device data:</strong> a notification token when you turn on notifications, and basic technical logs (IP address, browser or app version) to keep the service secure.</li>
      </ul>
      <p>We do not sell your personal data and we do not show third-party advertising.</p>

      <h2>Why we use it</h2>
      <ul>
        <li>To create your account and sign you in.</li>
        <li>To make bookings work: sharing your booking details with the business you book, reminders and updates.</li>
        <li>To send notifications and emails you asked for (booking confirmations, reminders, messages).</li>
        <li>To keep Duemet safe: preventing fraud and abuse, verifying businesses, and resolving disputes.</li>
        <li>To improve Duemet using aggregated, non-identifying statistics.</li>
      </ul>

      <h2>Who we share it with</h2>
      <ul>
        <li><strong>Businesses you book with</strong> see your name, contact details and booking details so they can serve you.</li>
        <li><strong>Service providers</strong> that run Duemet for us: hosting (Amazon Web Services, Vercel), file storage (Cloudflare), email delivery, maps (OpenStreetMap), and browser push notifications. They may only use the data to provide their service to us.</li>
        <li><strong>Authorities</strong> when the law requires it.</li>
      </ul>
      <p>Payments go directly between you and the business; Duemet does not hold or process your card details.</p>

      <h2>How long we keep it</h2>
      <p>
        We keep your data while your account is open. When you delete your account, your personal details are removed
        straight away. Records a business needs for its accounts (bookings, payments, reviews) are kept without your
        name, email or phone number. Backups are overwritten within 14 days.
      </p>

      <h2>Your choices and rights</h2>
      <ul>
        <li>See and change your details in your account settings.</li>
        <li>Turn notifications or location access off at any time in the app or your phone&apos;s settings.</li>
        <li>
          Delete your account and personal data yourself: <Link href="/delete-account">duemet / Delete your account</Link>,
          or email us.
        </li>
        <li>Ask us for a copy of your data or to correct it by emailing <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</li>
      </ul>

      <h2>Security</h2>
      <p>
        Data travels over encrypted connections, passwords are hashed, and access inside Duemet is limited to people
        who need it. No system is perfectly secure, so please use a strong password and keep it to yourself.
      </p>

      <h2>Children</h2>
      <p>Duemet is not meant for children under 13, and we do not knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>If we change this policy we will update the date above and, for important changes, tell you in the app or by email.</p>

      <h2>Contact</h2>
      <p>
        Questions about privacy: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
