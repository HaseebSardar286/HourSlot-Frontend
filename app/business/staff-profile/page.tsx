'use client';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import PageHeader from '@/components/PageHeader';
import Skeleton from '@/components/Skeleton';
import ImageUploadField from '@/components/media/ImageUploadField';
import styles from './staff-profile.module.css';

type Staff = {
  id: number;
  name: string;
  designation?: string;
  specialty?: string;
  bio?: string;
  photoUrl?: string | null;
  branchName?: string | null;
  businessName?: string | null;
  upcoming?: number;
};

const initials = (n: string) => n.trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();

export default function StaffProfilePage() {
  const [staff, setStaff] = useState<Staff | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', designation: '', specialty: '', bio: '' });

  useEffect(() => {
    apiFetch<Staff>('/api/business/staff/me')
      .then((mine) => {
        setStaff(mine);
        setForm({
          name: mine.name || '',
          designation: mine.designation || '',
          specialty: mine.specialty || '',
          bio: mine.bio || '',
        });
      })
      .catch((err: { message?: string }) => setError(err?.message || 'Could not load profile.'))
      .finally(() => setLoading(false));
  }, []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!staff) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/api/business/staff/${staff.id}/profile`, {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setStaff({ ...staff, ...form });
      setMessage('Profile saved.');
    } catch (err: unknown) {
      const e2 = err as { message?: string };
      setError(e2?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const missing = staff
    ? [!staff.photoUrl && 'photo', !staff.bio && 'short bio', !staff.specialty && 'specialties'].filter(Boolean) as string[]
    : [];

  if (loading) {
    return (
      <div className={styles.page}>
        <Skeleton variant="title" />
        <Skeleton variant="card" />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader title="My profile"
        subtitle={staff ? [staff.businessName, staff.branchName].filter(Boolean).join(' · ') || undefined : undefined} />
      {message && (
        <div className="success-alert">
          <i className="fa-solid fa-circle-check" /> {message}
        </div>
      )}
      {error && (
        <div className="error-alert">
          <i className="fa-solid fa-triangle-exclamation" /> {error}
        </div>
      )}
      {staff && missing.length > 0 && (
        <div className={styles.nudge}>
          <i className="fa-solid fa-user-pen" />
          <span><strong>Complete your profile.</strong> Customers see this when they choose who to book with. Still to add: {missing.join(', ')}.</span>
        </div>
      )}
      {staff && (
        <form className={`surface ${styles.form}`} onSubmit={onSubmit}>
          <ImageUploadField
            label="Your photo"
            hint="A clear, friendly photo of your face works best."
            src={staff.photoUrl}
            fallback={initials(staff.name || '?')}
            onUpload={async (file) => {
              const fd = new FormData();
              fd.append('file', file);
              const res = await apiFetch<{ photoUrl: string }>(`/api/business/staff/${staff.id}/photo`, { method: 'POST', body: fd });
              setStaff({ ...staff, photoUrl: res.photoUrl });
            }}
            onRemove={async () => {
              await apiFetch(`/api/business/staff/${staff.id}/photo`, { method: 'DELETE' });
              setStaff({ ...staff, photoUrl: null });
            }}
          />
          <div className="form-group">
            <label className="form-label" htmlFor="name">
              Display name
            </label>
            <input
              id="name"
              className="input-field"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="designation">
              Designation
            </label>
            <input
              id="designation"
              className="input-field"
              value={form.designation}
              onChange={(e) => setForm((p) => ({ ...p, designation: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="specialty">
              Specialty
            </label>
            <input
              id="specialty"
              className="input-field"
              value={form.specialty}
              onChange={(e) => setForm((p) => ({ ...p, specialty: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bio">
              Bio
            </label>
            <textarea
              id="bio"
              className="input-field"
              rows={4}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>
      )}
    </div>
  );
}
