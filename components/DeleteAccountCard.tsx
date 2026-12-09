import Link from 'next/link';

/** Account deletion entry point inside the app (Google Play / App Store require one). */
export default function DeleteAccountCard() {
  return (
    <section className="card" style={{ padding: 18, display: 'grid', gap: 8, marginBottom: 18 }}>
      <strong>
        <i className="fa-solid fa-user-xmark" style={{ color: '#dc2626' }} /> Delete account
      </strong>
      <p style={{ margin: 0, color: 'var(--text-muted)' }}>
        Permanently remove your account and personal details from Duemet.
      </p>
      <Link href="/delete-account" className="btn btn-outline btn-sm" style={{ justifySelf: 'start', color: '#dc2626', borderColor: '#fecaca' }}>
        Delete my account
      </Link>
    </section>
  );
}
