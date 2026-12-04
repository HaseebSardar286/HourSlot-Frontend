'use client';

import { useRef, useState } from 'react';
import styles from './ImageUploadField.module.css';

const MAX_MB = 5;

/**
 * Pick-and-upload for one image (staff photo, business logo, cover). Shows a preview in the final shape;
 * images are centre-fitted to that shape wherever they are shown.
 */
export default function ImageUploadField({ src, onUpload, onRemove, shape = 'circle', label, hint, fallback }: {
  src?: string | null;
  onUpload: (file: File) => Promise<unknown>;
  onRemove?: () => Promise<unknown>;
  shape?: 'circle' | 'square' | 'wide';
  label: string;
  hint?: string;
  /** Shown when there is no image (e.g. initials). */
  fallback?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const shown = preview || src || null;

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr(null);
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      setErr('Use a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setErr(`That image is too large. Use one under ${MAX_MB} MB.`);
      return;
    }
    const local = URL.createObjectURL(file);
    setPreview(local);
    setBusy(true);
    try {
      await onUpload(file);
    } catch (e) {
      setErr((e as { message?: string })?.message || 'Upload failed. Try again.');
    } finally {
      setPreview(null);
      URL.revokeObjectURL(local);
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove() {
    if (!onRemove) return;
    setBusy(true);
    setErr(null);
    try {
      await onRemove();
    } catch (e) {
      setErr((e as { message?: string })?.message || 'Could not remove the image.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${styles.wrap} ${shape === 'wide' ? styles.wrapWide : ''}`}>
      <button type="button" className={`${styles.frame} ${styles[shape]}`} onClick={() => input.current?.click()}
        disabled={busy} aria-label={shown ? `Change ${label.toLowerCase()}` : `Upload ${label.toLowerCase()}`}>
        {shown ? <img src={shown} alt="" /> : <span className={styles.empty}>{fallback ?? <i className="fa-regular fa-image" />}</span>}
        <span className={styles.overlay}><i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-camera'}`} /></span>
      </button>
      <div className={styles.side}>
        <strong>{label}</strong>
        {hint && <span>{hint}</span>}
        <div className={styles.actions}>
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Uploading…' : shown ? 'Change' : 'Upload'}
          </button>
          {src && onRemove && (
            <button type="button" className={styles.remove} disabled={busy} onClick={remove}>Remove</button>
          )}
        </div>
        {err && <p className={styles.err} role="alert">{err}</p>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden
        onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
