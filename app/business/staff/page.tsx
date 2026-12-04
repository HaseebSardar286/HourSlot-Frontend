'use client';

import { useState, useEffect, FormEvent } from 'react';
import { apiFetch } from '@/lib/api';
import { useOwnerPlan } from '@/lib/owner-plan-context';
import { atLimit, limitHint } from '@/lib/plan';
import PageHeader from '@/components/PageHeader';
import EmptyState from '@/components/EmptyState';
import Skeleton from '@/components/Skeleton';
import Modal from '@/components/Modal';
import ConfirmDialog from '@/components/ConfirmDialog';
import DataTable from '@/components/DataTable';
import FilterBar from '@/components/FilterBar';
import CustomSelect from '@/components/CustomSelect';
import ImageUploadField from '@/components/media/ImageUploadField';
import styles from './staff.module.css';

interface Branch {
  id: number;
  name: string;
}

interface Staff {
  id: number;
  name: string;
  designation?: string;
  specialty?: string | null;
  bio?: string | null;
  photoUrl?: string | null;
  active?: boolean;
  planFrozen?: boolean;
  rating?: number;
  userId?: number | null;
  branch: {
    id: number;
    name: string;
  };
}

const getInitials = (name: string) => {
  if (!name) return '';
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
};

type Invite = { id: number; email: string; displayName: string; status: string; branchName?: string; staffId?: number | null };
type InviteResult = { acceptPath: string; inviteToken: string };
type Upcoming = { count: number; bookings: { id: number; publicCode?: string; bookingTime: string }[] };

const errText = (e: unknown, f: string) => (e as { message?: string })?.message || f;
const fullLink = (path: string) => `${window.location.origin}${path}`;
const whatsappShare = (name: string, link: string) =>
  `https://wa.me/?text=${encodeURIComponent(`Hi ${name}, join our team on Duemet to see your bookings and shifts: ${link}`)}`;

const AVATAR_TONES = ['#0f1b33', '#2563eb', '#0f766e', '#7c2d12', '#334155', '#1d4ed8'];
const avatarTone = (name: string) => {
  let h = 0;
  for (const ch of name || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
};

export default function StaffPage() {
  const { plan, loaded: planLoaded, refresh: refreshPlan } = useOwnerPlan();
  const canAdd = planLoaded && !atLimit(plan, 'staff', 'max_staff');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [staffLoading, setStaffLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    designation: '',
    specialty: '',
    bio: '',
    branchId: '',
    inviteEmail: '',
  });
  const [photoOf, setPhotoOf] = useState<string | null>(null);
  const [appInvite, setAppInvite] = useState<Staff | null>(null);
  const [appEmail, setAppEmail] = useState('');
  const [shared, setShared] = useState<{ name: string; link: string } | null>(null);
  const [removing, setRemoving] = useState<{ staff: Staff; upcoming: Upcoming } | null>(null);
  const [reassignTo, setReassignTo] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    displayName: '',
    designation: '',
    branchId: '',
  });
  const [invites, setInvites] = useState<Invite[]>([]);
  const [inviting, setInviting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const loadInitialData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [branchData, inviteData] = await Promise.all([
        apiFetch<Branch[]>('/api/business/branches'),
        apiFetch<Invite[]>('/api/business/staff/invites').catch(() => [] as Invite[]),
      ]);
      setBranches(branchData);
      setInvites(inviteData);
      if (branchData.length > 0) {
        setSelectedBranchId(branchData[0].id.toString());
        setInviteForm((p) => ({ ...p, branchId: branchData[0].id.toString() }));
      }
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Could not load directory data. Please ensure branches exist.');
    } finally {
      setLoading(false);
    }
  };

  const loadStaffForBranch = async (branchId: string) => {
    if (!branchId) return;
    setStaffLoading(true);
    try {
      const data = await apiFetch<Staff[]>(`/api/business/branches/${branchId}/staff`);
      setStaffList(data);
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Could not load staff for branch.');
    } finally {
      setStaffLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data when the page opens
    loadInitialData();
  }, []);

  useEffect(() => {
    if (selectedBranchId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data when the page opens
      loadStaffForBranch(selectedBranchId);
    }
  }, [selectedBranchId]);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditClick = (staff: Staff) => {
    setEditingStaff(staff);
    setFormData({
      name: staff.name,
      designation: staff.designation || '',
      specialty: staff.specialty || '',
      bio: staff.bio || '',
      branchId: staff.branch.id.toString(),
      inviteEmail: '',
    });
    setPhotoOf(staff.photoUrl || null);
    setShowForm(true);
  };

  const handleAddClick = () => {
    setEditingStaff(null);
    setFormData({
      name: '',
      designation: '',
      specialty: '',
      bio: '',
      branchId: selectedBranchId,
      inviteEmail: '',
    });
    setPhotoOf(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.branchId) {
      setError('Staff name and branch are required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setMessage(null);

    const payload = {
      name: formData.name.trim(),
      designation: formData.designation.trim(),
      specialty: formData.specialty.trim(),
      bio: formData.bio.trim(),
      branchId: parseInt(formData.branchId),
    };

    try {
      if (editingStaff) {
        await apiFetch(`/api/business/staff/${editingStaff.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMessage('Staff member details updated!');
      } else {
        const added = await apiFetch<{ id: number }>('/api/business/staff', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage(`${payload.name} added. They can take bookings straight away.`);
        if (formData.inviteEmail.trim() && added?.id) {
          try {
            const res = await apiFetch<InviteResult>(`/api/business/staff/${added.id}/invite`, {
              method: 'POST', body: JSON.stringify({ email: formData.inviteEmail.trim() }),
            });
            setShared({ name: payload.name, link: fullLink(res.acceptPath) });
            setMessage(`${payload.name} added and invited to the app.`);
          } catch (e) {
            setError(`${payload.name} was added, but the invite failed: ${errText(e, 'try again from their card.')}`);
          }
        }
      }
      setShowForm(false);
      await loadStaffForBranch(selectedBranchId);
      await refreshPlan();
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Failed to save staff member details.');
    } finally {
      setSubmitting(false);
    }
  };

  const reloadAll = async () => {
    await Promise.all([loadStaffForBranch(selectedBranchId), loadInitialData()]);
  };

  /** Remove: if bookings are still assigned, ask who should take them first. */
  const startRemove = async (s: Staff) => {
    setError(null);
    setMessage(null);
    setBusyId(s.id);
    try {
      const upcoming = await apiFetch<Upcoming>(`/api/business/staff/${s.id}/upcoming`);
      if (upcoming.count > 0) {
        setReassignTo('');
        setRemoving({ staff: s, upcoming });
      } else {
        setDeleteId(s.id);
      }
    } catch (e) {
      setError(errText(e, 'Could not check their bookings.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    setDeleting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ message?: string }>(`/api/business/staff/${deleteId}/remove`, { method: 'DELETE' });
      setMessage(res?.message || 'Staff member removed.');
      setDeleteId(null);
      await loadStaffForBranch(selectedBranchId);
      await refreshPlan();
    } catch (err: unknown) {
      setError(errText(err, 'Failed to remove staff member.'));
      setDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  const reassignAndRemove = async () => {
    if (!removing || !reassignTo) return;
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/api/business/staff/${removing.staff.id}/reassign`, {
        method: 'POST', body: JSON.stringify({ toStaffId: Number(reassignTo) }),
      });
      const res = await apiFetch<{ message?: string }>(`/api/business/staff/${removing.staff.id}/remove`, { method: 'DELETE' });
      setMessage(res?.message || 'Staff member removed.');
      setRemoving(null);
      await loadStaffForBranch(selectedBranchId);
      await refreshPlan();
    } catch (e) {
      setError(errText(e, 'Could not move the bookings.'));
    } finally {
      setDeleting(false);
    }
  };

  const togglePause = async (s: Staff) => {
    setBusyId(s.id);
    setError(null);
    try {
      const res = await apiFetch<{ message?: string }>(`/api/business/staff/${s.id}/${s.active === false ? 'resume' : 'pause'}`, { method: 'POST' });
      setMessage(res?.message || 'Updated.');
      await loadStaffForBranch(selectedBranchId);
    } catch (e) {
      setError(errText(e, 'Could not update.'));
    } finally {
      setBusyId(null);
    }
  };

  const sendAppInvite = async () => {
    if (!appInvite) return;
    setInviting(true);
    setError(null);
    try {
      const res = await apiFetch<InviteResult>(`/api/business/staff/${appInvite.id}/invite`, {
        method: 'POST', body: JSON.stringify({ email: appEmail.trim() }),
      });
      setShared({ name: appInvite.name, link: fullLink(res.acceptPath) });
      setMessage(`Invite sent to ${appEmail.trim()}.`);
      setAppInvite(null);
      await loadInitialData();
    } catch (e) {
      setError(errText(e, 'Invite failed.'));
    } finally {
      setInviting(false);
    }
  };

  const resendInvite = async (inv: Invite) => {
    setError(null);
    try {
      const res = await apiFetch<InviteResult>(`/api/business/staff/invites/${inv.id}/resend`, { method: 'POST' });
      setShared({ name: inv.displayName, link: fullLink(res.acceptPath) });
      setMessage(`Invite sent again to ${inv.email}. The old link no longer works.`);
      await loadInitialData();
    } catch (e) {
      setError(errText(e, 'Could not resend.'));
    }
  };

  const cancelInvite = async (inv: Invite) => {
    setError(null);
    try {
      await apiFetch(`/api/business/staff/invites/${inv.id}`, { method: 'DELETE' });
      setMessage(`Invite for ${inv.displayName} cancelled.`);
      await loadInitialData();
    } catch (e) {
      setError(errText(e, 'Could not cancel.'));
    }
  };

  const uploadPhoto = async (id: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch<{ photoUrl: string }>(`/api/business/staff/${id}/photo`, { method: 'POST', body: form });
    setPhotoOf(res.photoUrl);
    await loadStaffForBranch(selectedBranchId);
  };
  const removePhoto = async (id: number) => {
    await apiFetch(`/api/business/staff/${id}/photo`, { method: 'DELETE' });
    setPhotoOf(null);
    await loadStaffForBranch(selectedBranchId);
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <Skeleton variant="title" />
        <Skeleton variant="row" count={4} />
      </div>
    );
  }

  // Calculate statistics
  const ratedStaff = staffList.filter((s) => s.rating != null && s.rating > 0);
  const avgRating =
    ratedStaff.length > 0
      ? (ratedStaff.reduce((acc, curr) => acc + (curr.rating || 0), 0) / ratedStaff.length).toFixed(1)
      : 'N/A';
  const pendingInvites = invites.filter((inv) => inv.status === 'PENDING').length;

  // Filter staff directory list
  const filteredStaff = staffList.filter(
    (s) =>
      (s.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.designation && s.designation.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Staff"
        subtitle={
          canAdd
            ? 'Add your team, their photos and services. Invite them to the app to see their own bookings and shifts.'
            : limitHint(plan, 'max_staff', 'staff members')
        }
        actions={
          canAdd ? (
            <button type="button" className="btn btn-primary" onClick={handleAddClick} disabled={branches.length === 0}>
              <i className="fa-solid fa-plus" /> Add Staff
            </button>
          ) : undefined
        }
      />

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

      {shared && (
        <div className={styles.sharePanel}>
          <div>
            <strong>Invite link for {shared.name}</strong>
            <code>{shared.link}</code>
          </div>
          <div className={styles.shareBtns}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigator.clipboard?.writeText(shared.link).then(() => setMessage('Link copied.'))}>
              <i className="fa-regular fa-copy" /> Copy
            </button>
            <a className="btn btn-outline btn-sm" href={whatsappShare(shared.name, shared.link)} target="_blank" rel="noreferrer">
              <i className="fa-brands fa-whatsapp" /> WhatsApp
            </a>
            <button type="button" className={styles.shareClose} aria-label="Close" onClick={() => setShared(null)}>×</button>
          </div>
        </div>
      )}

      {branches.length > 0 && (
        <div className={styles.statsRow}>
          <div className={styles.statCard}>
            <div className={styles.statIcon}>
              <i className="fa-solid fa-users" />
            </div>
            <div className={styles.statInfo}>
              <div className={styles.statValue}>{staffList.length}</div>
              <div className={styles.statLabel}>Team Specialists</div>
            </div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statIcon}>
              <i className="fa-solid fa-star" style={{ color: '#d97706' }} />
            </div>
            <div className={styles.statInfo}>
              <div className={styles.statValue}>{avgRating}</div>
              <div className={styles.statLabel}>Average Rating</div>
            </div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statIcon}>
              <i className="fa-solid fa-envelope-open-text" />
            </div>
            <div className={styles.statInfo}>
              <div className={styles.statValue}>{pendingInvites}</div>
              <div className={styles.statLabel}>Pending Invites</div>
            </div>
          </div>
        </div>
      )}

      {branches.length > 0 && canAdd && (
        <div className={styles.inviteCard}>
          <h3>Invite someone new to the app</h3>
          <p className={styles.inviteHint}>We email them a link (valid 7 days). They set a password, or sign in if they already use Duemet, and join this branch. Already added someone? Use &ldquo;Invite to app&rdquo; on their card instead.</p>
          <div className={styles.inviteGrid}>
            <input
              className="input-field"
              placeholder="Email"
              value={inviteForm.email}
              onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
            />
            <input
              className="input-field"
              placeholder="Display name"
              value={inviteForm.displayName}
              onChange={(e) => setInviteForm((p) => ({ ...p, displayName: e.target.value }))}
            />
            <input
              className="input-field"
              placeholder="Designation"
              value={inviteForm.designation}
              onChange={(e) => setInviteForm((p) => ({ ...p, designation: e.target.value }))}
            />
            <CustomSelect
              options={branches.map((b) => ({ value: b.id.toString(), label: b.name }))}
              value={inviteForm.branchId}
              onChange={(val) => setInviteForm((p) => ({ ...p, branchId: val }))}
              searchable={false}
              placeholder="Branch"
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={inviting}
              onClick={async () => {
                setInviting(true);
                setError(null);
                try {
                  const res = await apiFetch<InviteResult>('/api/business/staff/invites', {
                    method: 'POST',
                    body: JSON.stringify({
                      email: inviteForm.email,
                      displayName: inviteForm.displayName,
                      designation: inviteForm.designation || null,
                      branchId: Number(inviteForm.branchId),
                    }),
                  });
                  setShared({ name: inviteForm.displayName, link: fullLink(res.acceptPath) });
                  setMessage(`Invite emailed to ${inviteForm.email}. You can also share the link below.`);
                  setInviteForm((p) => ({ ...p, email: '', displayName: '', designation: '' }));
                  await loadInitialData();
                  await refreshPlan();
                } catch (err: unknown) {
                  setError((err as { message?: string })?.message || 'Invite failed.');
                } finally {
                  setInviting(false);
                }
              }}
            >
              {inviting ? 'Creating…' : 'Create invite'}
            </button>
          </div>
          {invites.filter((i) => i.status !== 'REVOKED').length > 0 && (
            <div className={styles.inviteList}>
              {invites.filter((i) => i.status !== 'REVOKED').slice(0, 8).map((inv) => (
                <div
                  key={inv.id}
                  className={`${styles.inviteChip} ${
                    inv.status === 'ACCEPTED' ? styles.statusAccepted : styles.statusPending
                  }`}
                >
                  <i className={inv.status === 'ACCEPTED' ? 'fa-solid fa-circle-check' : 'fa-regular fa-clock'} />
                  <span>
                    <strong>{inv.displayName}</strong> ({inv.email}) ·{' '}
                    {inv.status === 'PENDING' ? 'Waiting' : inv.status === 'ACCEPTED' ? 'Joined' : 'Expired'}
                    {inv.branchName ? ` @ ${inv.branchName}` : ''}
                  </span>
                  {inv.status !== 'ACCEPTED' && (
                    <span className={styles.inviteActions}>
                      <button type="button" onClick={() => resendInvite(inv)}>Resend</button>
                      {inv.status === 'PENDING' && <button type="button" onClick={() => cancelInvite(inv)}>Cancel</button>}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {branches.length === 0 ? (
        <EmptyState
          icon="fa-location-dot"
          title="Branches required"
          description="Create at least one branch before listing staff members."
          actionLabel="Add branch"
          onAction={() => {
            window.location.href = '/business/branches';
          }}
        />
      ) : (
        <>
          <div className={styles.searchBarContainer}>
            <FilterBar>
              <label className="form-label" htmlFor="branchFilter">
              Filter Branch:
            </label>
              <div style={{ minWidth: '180px' }}>
                <CustomSelect
                  id="branchFilter"
                  options={branches.map((b) => ({ value: b.id.toString(), label: b.name }))}
                  value={selectedBranchId}
                  onChange={setSelectedBranchId}
                  searchable={false}
                />
              </div>
            </FilterBar>

            <div className={styles.searchContainer}>
              <i className={`fa-solid fa-magnifying-glass ${styles.searchIcon}`} />
              <input
                type="text"
                className={`input-field ${styles.searchInput}`}
                placeholder="Search staff name or role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {staffLoading ? (
            <Skeleton variant="row" count={4} />
          ) : filteredStaff.length === 0 ? (
            <EmptyState
              icon={canAdd ? 'fa-users' : 'fa-lock'}
              title={canAdd ? 'No staff at this branch' : 'Staff limit reached'}
              description={
                canAdd
                  ? 'Add specialists to manage their shifts and bookings.'
                  : limitHint(plan, 'max_staff', 'staff members')
              }
              actionLabel={canAdd ? 'Add staff member' : undefined}
              onAction={canAdd ? handleAddClick : undefined}
            />
          ) : (
            <div className={styles.staffGrid}>
              {filteredStaff.map((s) => (
                <div key={s.id} className={`${styles.staffCard} ${s.active === false ? styles.staffPaused : ''}`}>
                  <div className={styles.cardHeader}>
                    {s.photoUrl ? (
                      <img className={styles.avatarImg} src={s.photoUrl} alt="" />
                    ) : (
                      <div className={styles.avatarCircle} style={{ background: avatarTone(s.name) }}>
                        {getInitials(s.name)}
                      </div>
                    )}
                    <div className={styles.headerText}>
                      <h4 className={styles.staffName}>{s.name}</h4>
                      <span className={styles.staffDesignation}>{s.designation || 'Team member'}</span>
                    </div>
                    <span className={styles.staffRating} title="Average rating">
                      <i className="fa-solid fa-star" /> {s.rating ? s.rating.toFixed(1) : 'New'}
                    </span>
                  </div>

                  <div className={styles.staffMeta}>
                    <span><i className="fa-solid fa-location-dot" /> {s.branch.name}</span>
                    {s.planFrozen ? (
                      <a className={styles.pausedTag} href="/business/plan" title="Your plan has fewer staff places. Choose who stays active on the Subscription page."><i className="fa-solid fa-snowflake" /> Frozen by plan</a>
                    ) : s.active === false && <span className={styles.pausedTag}><i className="fa-solid fa-pause" /> Paused</span>}
                    {s.userId ? (
                      <span className={styles.staffLinked}><i className="fa-solid fa-circle-check" /> Has app login</span>
                    ) : invites.some((i) => i.staffId === s.id && i.status === 'PENDING') ? (
                      <span title="Invite sent. Waiting for them to accept."><i className="fa-regular fa-clock" /> Invite sent</span>
                    ) : (
                      <span title="Bookings can be assigned, but this person can't sign in yet.">
                        <i className="fa-regular fa-user" /> No app login
                      </span>
                    )}
                  </div>

                  <div className={styles.staffFoot}>
                    <button type="button" className={styles.staffBtn} onClick={() => handleEditClick(s)}>
                      <i className="fa-regular fa-pen-to-square" /> Edit
                    </button>
                    {!s.userId && !invites.some((i) => i.staffId === s.id && i.status === 'PENDING') && (
                      <button type="button" className={styles.staffBtn} onClick={() => { setAppEmail(''); setAppInvite(s); }}>
                        <i className="fa-regular fa-paper-plane" /> Invite to app
                      </button>
                    )}
                    {!s.planFrozen && <button
                      type="button"
                      className={styles.staffIconBtn}
                      disabled={busyId === s.id}
                      onClick={() => togglePause(s)}
                      aria-label={s.active === false ? `Resume ${s.name}` : `Pause ${s.name}`}
                      title={s.active === false ? 'Resume: bookable and can sign in again' : 'Pause: no new bookings, no staff login'}
                    >
                      <i className={`fa-solid ${s.active === false ? 'fa-play' : 'fa-pause'}`} />
                    </button>}
                    <button
                      type="button"
                      className={`${styles.staffIconBtn} ${styles.staffDanger}`}
                      disabled={busyId === s.id}
                      onClick={() => startRemove(s)}
                      aria-label={`Remove ${s.name}`}
                      title="Remove from team"
                    >
                      <i className="fa-regular fa-trash-can" />
                    </button>
                  </div>
                </div>              ))}
            </div>
          )}
        </>
      )}

      <Modal
        open={showForm}
        title={editingStaff ? 'Edit staff member' : 'Add staff member'}
        onClose={() => setShowForm(false)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" form="staff-form" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingStaff ? 'Update details' : 'Add staff'}
            </button>
          </>
        }
      >
        <form id="staff-form" onSubmit={handleSubmit} className={styles.form}>
          {editingStaff && (
            <ImageUploadField
              label="Photo"
              hint="Shown to customers when they pick who to book with."
              src={photoOf}
              fallback={getInitials(editingStaff.name)}
              onUpload={(f) => uploadPhoto(editingStaff.id, f)}
              onRemove={() => removePhoto(editingStaff.id)}
            />
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="staffName">
              Name:
            </label>
            <input
              id="staffName"
              type="text"
              className="input-field"
              value={formData.name}
              onChange={(e) => handleInputChange('name', e.target.value)}
              placeholder="e.g. Sarah Connor"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="staffDesignation">
              Designation:
            </label>
            <input
              id="staffDesignation"
              type="text"
              className="input-field"
              value={formData.designation}
              onChange={(e) => handleInputChange('designation', e.target.value)}
              placeholder="e.g. Senior Hairstylist"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="staffBranch">
              Assigned branch:
            </label>
            <CustomSelect
              id="staffBranch"
              options={branches.map((b) => ({ value: b.id.toString(), label: b.name }))}
              value={formData.branchId}
              onChange={(val) => handleInputChange('branchId', val)}
              searchable={false}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="staffSpecialty">
              Specialties (optional):
            </label>
            <input
              id="staffSpecialty"
              type="text"
              className="input-field"
              maxLength={200}
              value={formData.specialty}
              onChange={(e) => handleInputChange('specialty', e.target.value)}
              placeholder="e.g. Bridal makeup, keratin"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="staffBio">
              Short bio (optional, shown to customers):
            </label>
            <textarea
              id="staffBio"
              className="input-field"
              rows={3}
              maxLength={500}
              value={formData.bio}
              onChange={(e) => handleInputChange('bio', e.target.value)}
            />
          </div>
          {!editingStaff && (
            <div className="form-group">
              <label className="form-label" htmlFor="staffInviteEmail">
                Invite to the app (optional):
              </label>
              <input
                id="staffInviteEmail"
                type="email"
                className="input-field"
                value={formData.inviteEmail}
                onChange={(e) => handleInputChange('inviteEmail', e.target.value)}
                placeholder="Their email, to see bookings and shifts"
              />
              <span className={styles.fieldHint}>You can add a photo after saving, or let them add their own.</span>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteId != null}
        title="Remove staff member"
        message="Remove this person from your team? They lose staff access. Their past bookings and reports are kept."
        confirmLabel="Remove"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />

      <Modal
        open={appInvite != null}
        title={appInvite ? `Invite ${appInvite.name} to the app` : ''}
        onClose={() => setAppInvite(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setAppInvite(null)} disabled={inviting}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={sendAppInvite} disabled={inviting || !appEmail.includes('@')}>
              {inviting ? 'Sending…' : 'Send invite'}
            </button>
          </>
        }
      >
        <p className={styles.inviteHint}>
          They&apos;ll get an email link (valid 7 days) to set a password, or to sign in if they already use Duemet.
          Their login is linked to this staff card, so their bookings, shifts and photo stay the same.
        </p>
        <label className="form-label" htmlFor="appInviteEmail">Their email</label>
        <input id="appInviteEmail" type="email" className="input-field" value={appEmail} onChange={(e) => setAppEmail(e.target.value)} />
      </Modal>

      <Modal
        open={removing != null}
        title={removing ? `Before removing ${removing.staff.name}` : ''}
        onClose={() => setRemoving(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setRemoving(null)} disabled={deleting}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={reassignAndRemove} disabled={deleting || !reassignTo}>
              {deleting ? 'Working…' : 'Move bookings and remove'}
            </button>
          </>
        }
      >
        {removing && (
          <>
            <p className={styles.inviteHint}>
              {removing.staff.name} has {removing.upcoming.count} upcoming booking{removing.upcoming.count === 1 ? '' : 's'}.
              Choose who should take {removing.upcoming.count === 1 ? 'it' : 'them'}. Customers keep their time slots.
            </p>
            <ul className={styles.upcomingList}>
              {removing.upcoming.bookings.slice(0, 5).map((b) => (
                <li key={b.id}>{new Date(b.bookingTime).toLocaleString()}{b.publicCode ? ` · ${b.publicCode}` : ''}</li>
              ))}
              {removing.upcoming.count > 5 && <li>…and {removing.upcoming.count - 5} more</li>}
            </ul>
            <label className="form-label" htmlFor="reassignTo">Move to</label>
            <CustomSelect
              id="reassignTo"
              options={staffList.filter((x) => x.id !== removing.staff.id && x.active !== false).map((x) => ({ value: String(x.id), label: x.name }))}
              value={reassignTo}
              onChange={setReassignTo}
              searchable={false}
              placeholder="Choose a team member"
            />
            <p className={styles.fieldHint}>Prefer to keep them? Close this and use Pause instead.</p>
          </>
        )}
      </Modal>
    </div>
  );
}
