"use client";

import React, { useEffect, useRef, useState } from "react";
import { PowerOff } from "lucide-react";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import { errorMessage } from "../../lib/api/client";
import type { Badge } from "../../lib/api/badges";
import dialog from "../users/RestrictUserDialog.module.css";

interface DeactivateBadgeDialogProps {
  badge: Badge | null;
  onClose: () => void;
  /** The dialog closes when it resolves. */
  onConfirm: () => Promise<void>;
}

export const DeactivateBadgeDialog: React.FC<DeactivateBadgeDialogProps> = ({
  badge,
  ...props
}) => (badge ? <Dialog key={badge.id} badge={badge} {...props} /> : null);

const Dialog: React.FC<DeactivateBadgeDialogProps & { badge: Badge }> = ({
  badge,
  onClose,
  onConfirm,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className={dialog.overlay} onClick={() => !busy && onClose()}>
      <div
        className={dialog.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="deactivate-badge-title"
        aria-describedby="deactivate-badge-desc"
        onClick={(event) => event.stopPropagation()}
      >
        <span className={dialog.iconCircle} aria-hidden="true">
          <PowerOff />
        </span>
        <h2 id="deactivate-badge-title" className={dialog.title}>
          Deactivate this badge?
        </h2>
        <p id="deactivate-badge-desc" className={dialog.desc}>
          <strong>{badge.name}</strong> will no longer be offered in the app.
          Badges already gifted stay on posts and profiles, and you can
          reactivate it at any time.
        </p>

        {error && <ErrorState message={error} compact />}

        <div className={dialog.actions}>
          <button
            type="button"
            className={dialog.ban}
            onClick={confirm}
            disabled={busy}
          >
            {busy && <InlineSpinner />} Deactivate badge
          </button>
        </div>
        <button
          ref={cancelRef}
          type="button"
          className={dialog.cancel}
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

export default DeactivateBadgeDialog;
