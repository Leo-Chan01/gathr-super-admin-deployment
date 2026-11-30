"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import { errorMessage } from "../../lib/api/client";
import styles from "./RestrictUserDialog.module.css";

export type Restriction = "BANNED" | "SUSPENDED";

/** Backend limit on `AdminStatusDto.reason`. */
const REASON_MAX = 2000;

interface RestrictUserDialogProps {
  /** Name of the user to restrict; `null` hides the dialog. */
  userName: string | null;
  onClose: () => void;
  /** Performs the status change; the dialog closes when it resolves. */
  onConfirm: (status: Restriction, reason: string) => Promise<void>;
}

export const RestrictUserDialog: React.FC<RestrictUserDialogProps> = ({
  userName,
  onClose,
  onConfirm,
}) => {
  if (!userName) return null;
  return (
    <Dialog
      key={userName}
      userName={userName}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
};

const Dialog: React.FC<RestrictUserDialogProps & { userName: string }> = ({
  userName,
  onClose,
  onConfirm,
}) => {
  const [busy, setBusy] = useState<Restriction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  const trimmed = reason.trim();
  const reasonMissing = trimmed.length === 0;

  useEffect(() => {
    reasonRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const confirm = async (status: Restriction) => {
    if (reasonMissing) {
      setTouched(true);
      reasonRef.current?.focus();
      return;
    }
    setBusy(status);
    setError(null);
    try {
      await onConfirm(status, trimmed);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  };

  const showReasonError = touched && reasonMissing;

  return (
    <div className={styles.overlay} onClick={() => !busy && onClose()}>
      <div
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="restrict-title"
        aria-describedby="restrict-desc"
        onClick={(event) => event.stopPropagation()}
      >
        <span className={styles.iconCircle} aria-hidden="true">
          <ShieldAlert />
        </span>
        <h2 id="restrict-title" className={styles.title}>
          Are you sure you want to ban this user?
        </h2>
        <p id="restrict-desc" className={styles.desc}>
          <strong>{userName}</strong> will lose access to Gathr. Choose how
          strict this should be:
        </p>

        <ul className={styles.options}>
          <li>
            <strong>Ban</strong> — permanent removal for serious or repeated
            violations.
          </li>
          <li>
            <strong>Suspend</strong> — temporary hold while you investigate.
            Easy to lift later.
          </li>
        </ul>

        <div className={styles.reasonField}>
          <label htmlFor="restrict-reason" className={styles.reasonLabel}>
            Reason
          </label>
          <textarea
            id="restrict-reason"
            ref={reasonRef}
            className={`${styles.reasonInput} ${showReasonError ? styles.reasonInputError : ""}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            onBlur={() => setTouched(true)}
            maxLength={REASON_MAX}
            rows={3}
            placeholder="e.g. Repeated reports of fraudulent fundraising campaigns"
            disabled={busy !== null}
            aria-invalid={showReasonError}
            aria-describedby="restrict-reason-hint"
          />
          <div id="restrict-reason-hint" className={styles.reasonHint}>
            <span className={showReasonError ? styles.reasonHintError : ""}>
              {showReasonError
                ? "Add a reason before banning or suspending."
                : "This is included in the email sent to the user."}
            </span>
            <span>
              {reason.length}/{REASON_MAX}
            </span>
          </div>
        </div>

        {error && <ErrorState message={error} compact />}

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.suspend}
            onClick={() => confirm("SUSPENDED")}
            disabled={busy !== null}
          >
            {busy === "SUSPENDED" && <InlineSpinner />} Suspend
          </button>
          <button
            type="button"
            className={styles.ban}
            onClick={() => confirm("BANNED")}
            disabled={busy !== null}
          >
            {busy === "BANNED" && <InlineSpinner />} Ban
          </button>
        </div>
        <button
          type="button"
          className={styles.cancel}
          onClick={onClose}
          disabled={busy !== null}
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

export default RestrictUserDialog;
