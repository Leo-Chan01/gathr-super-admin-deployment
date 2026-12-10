"use client";

import React, { useEffect, useRef, useState } from "react";
import { ImageOff, ImagePlus } from "lucide-react";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import UserAvatar from "../common/UserAvatar";
import { errorMessage } from "../../lib/api/client";
import {
  MIN_BADGE_WORTH,
  uploadBadgeImage,
  type Badge,
  type BadgeInput,
} from "../../lib/api/badges";
import dialog from "../users/RestrictUserDialog.module.css";
import styles from "./Badges.module.css";

interface BadgeFormDialogProps {
  /** `null` closes the dialog; `"new"` creates; a badge edits it. */
  target: Badge | "new" | null;
  onClose: () => void;
  /** Saves the changed fields; the dialog closes when it resolves. */
  onSubmit: (input: Partial<BadgeInput>) => Promise<void>;
}

export const BadgeFormDialog: React.FC<BadgeFormDialogProps> = ({
  target,
  ...props
}) =>
  target ? (
    <Form
      key={target === "new" ? "new" : target.id}
      badge={target === "new" ? null : target}
      {...props}
    />
  ) : null;

// Naira with at most two decimals.
const WORTH_PATTERN = /^\d+(\.\d{1,2})?$/;

const Form: React.FC<
  Omit<BadgeFormDialogProps, "target"> & { badge: Badge | null }
> = ({ badge, onClose, onSubmit }) => {
  const [name, setName] = useState(badge?.name ?? "");
  const [worth, setWorth] = useState(badge ? String(badge.worth) : "");
  const [imageUrl, setImageUrl] = useState(badge?.imageUrl ?? "");
  const [isActive, setIsActive] = useState(badge?.isActive ?? true);
  const [preview, setPreview] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy && !uploading) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy, uploading]);

  // Release the local preview once it is replaced or the dialog closes.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const trimmedName = name.trim();
  const worthValue = Number(worth);
  const nameError = !trimmedName ? "Give the badge a name." : null;
  const worthError = !WORTH_PATTERN.test(worth.trim())
    ? "Enter a price in Naira, e.g. 500 or 499.99."
    : worthValue < MIN_BADGE_WORTH
      ? `The price must be at least ₦${MIN_BADGE_WORTH}.`
      : null;
  const imageError = !imageUrl ? "Upload the badge artwork." : null;
  const invalid = Boolean(nameError || worthError || imageError);

  const changes: Partial<BadgeInput> = badge
    ? {
        ...(trimmedName !== badge.name && { name: trimmedName }),
        ...(imageUrl !== badge.imageUrl && { imageUrl }),
        ...(worthValue !== badge.worth && { worth: worthValue }),
        ...(isActive !== badge.isActive && { isActive }),
      }
    : { name: trimmedName, imageUrl, worth: worthValue, isActive };
  const unchanged = badge !== null && Object.keys(changes).length === 0;

  const pickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file (PNG, JPG, SVG or WebP).");
      return;
    }
    setError(null);
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      setImageUrl(await uploadBadgeImage(file));
    } catch (err) {
      setPreview(undefined);
      setError(`Upload failed: ${errorMessage(err)}`);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (invalid || unchanged || uploading) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(changes);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const locked = busy || uploading;
  const show = (message: string | null) => (submitted ? message : null);

  return (
    <div className={dialog.overlay} onClick={() => !locked && onClose()}>
      <form
        className={`${dialog.dialog} ${styles.formDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="badge-form-title"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
        noValidate
      >
        <h2 id="badge-form-title" className={styles.formTitle}>
          {badge ? "Edit badge" : "New badge"}
        </h2>
        <p className={styles.formDesc}>
          {badge
            ? "Changes apply to new gifts. Badges already sent keep their history."
            : "People buy badges to tip a post's author. The price is per badge, in Naira."}
        </p>

        <div className={styles.field}>
          <span className={styles.label} id="badge-art-label">
            Artwork
          </span>
          <div className={styles.upload}>
            <span className={styles.uploadPreview}>
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" />
              ) : (
                <UserAvatar
                  src={imageUrl}
                  alt=""
                  imageClassName=""
                  fallback={<ImageOff aria-hidden="true" />}
                />
              )}
            </span>
            <span className={styles.uploadSide}>
              <button
                type="button"
                className={styles.uploadButton}
                onClick={() => fileRef.current?.click()}
                disabled={locked}
                aria-describedby="badge-art-label"
              >
                {uploading ? <InlineSpinner /> : <ImagePlus aria-hidden />}
                {uploading
                  ? "Uploading…"
                  : imageUrl
                    ? "Replace image"
                    : "Upload image"}
              </button>
              <span
                className={`${styles.hint} ${show(imageError) ? styles.hintError : ""}`}
              >
                {show(imageError) ?? "Square PNG or SVG with a transparent background works best."}
              </span>
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className={styles.fileInput}
              onChange={pickFile}
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>
        </div>

        <label className={styles.field}>
          <span className={styles.label}>Name</span>
          <input
            ref={nameRef}
            className={`${styles.input} ${show(nameError) ? styles.inputError : ""}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Golden Heart"
            maxLength={60}
            disabled={busy}
            aria-invalid={Boolean(show(nameError))}
          />
          {show(nameError) && (
            <span className={`${styles.hint} ${styles.hintError}`}>
              {nameError}
            </span>
          )}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Price per badge</span>
          <span className={styles.moneyInput}>
            <span className={styles.currency} aria-hidden="true">
              ₦
            </span>
            <input
              className={`${styles.input} ${show(worthError) ? styles.inputError : ""}`}
              value={worth}
              onChange={(event) => setWorth(event.target.value)}
              placeholder="500"
              inputMode="decimal"
              disabled={busy}
              aria-invalid={Boolean(show(worthError))}
            />
          </span>
          {show(worthError) && (
            <span className={`${styles.hint} ${styles.hintError}`}>
              {worthError}
            </span>
          )}
        </label>

        <div className={styles.toggleRow}>
          <span className={styles.toggleText}>
            <span className={styles.label} id="badge-active-label">
              Available to buy
            </span>
            <span className={styles.hint}>
              Inactive badges are hidden from the app&apos;s catalog.
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-labelledby="badge-active-label"
            className={`${styles.switch} ${isActive ? styles.switchOn : ""}`}
            onClick={() => setIsActive((value) => !value)}
            disabled={busy}
          />
        </div>

        {error && (
          <div className={styles.formError}>
            <ErrorState message={error} compact />
          </div>
        )}

        <div className={styles.formActions}>
          <button
            type="button"
            className={styles.secondary}
            onClick={onClose}
            disabled={locked}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={styles.primary}
            disabled={locked || unchanged}
          >
            {busy && <InlineSpinner />}
            {badge ? "Save changes" : "Create badge"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default BadgeFormDialog;
