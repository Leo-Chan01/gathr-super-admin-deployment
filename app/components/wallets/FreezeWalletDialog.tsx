"use client";

import React, { useEffect, useRef, useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import { errorMessage } from "../../lib/api/client";
import type { WalletAccount } from "../../lib/api/walletAdapters";
import dialog from "../users/RestrictUserDialog.module.css";
import drawer from "../dashboard/KYCDetailDrawer.module.css";

interface FreezeWalletDialogProps {
  wallet: WalletAccount | null;
  onClose: () => void;
  /** Locks (true) or unlocks (false); the dialog closes when it resolves. */
  onConfirm: (isLocked: boolean, reason?: string) => Promise<void>;
}

export const FreezeWalletDialog: React.FC<FreezeWalletDialogProps> = ({
  wallet,
  ...props
}) => (wallet ? <Dialog key={wallet.id} wallet={wallet} {...props} /> : null);

const Dialog: React.FC<FreezeWalletDialogProps & { wallet: WalletAccount }> = ({
  wallet,
  onClose,
  onConfirm,
}) => {
  const freezing = !wallet.isLocked;
  const [reason, setReason] = useState("");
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
    if (freezing && !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(freezing, freezing ? reason.trim() : undefined);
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
        aria-labelledby="freeze-title"
        aria-describedby="freeze-desc"
        onClick={(event) => event.stopPropagation()}
      >
        <span className={dialog.iconCircle} aria-hidden="true">
          {freezing ? <Lock /> : <LockOpen />}
        </span>
        <h2 id="freeze-title" className={dialog.title}>
          {freezing ? "Freeze this wallet?" : "Unfreeze this wallet?"}
        </h2>
        <p id="freeze-desc" className={dialog.desc}>
          {freezing ? (
            <>
              <strong>{wallet.ownerName}</strong> won&apos;t be able to pay or
              withdraw from this {wallet.kind.toLowerCase()} wallet. They see
              the reason you give.
            </>
          ) : (
            <>
              <strong>{wallet.ownerName}</strong> can pay and withdraw again.
              {wallet.lockedReason && (
                <> It was frozen for: “{wallet.lockedReason}”.</>
              )}
            </>
          )}
        </p>

        {freezing && (
          <textarea
            className={drawer.otherReason}
            placeholder="Reason, e.g. Suspected fraud under review"
            value={reason}
            rows={3}
            onChange={(event) => setReason(event.target.value)}
            aria-label="Reason for freezing"
          />
        )}

        {error && <ErrorState message={error} compact />}

        <div className={dialog.actions}>
          <button
            type="button"
            className={freezing ? dialog.ban : dialog.suspend}
            onClick={confirm}
            disabled={busy || (freezing && !reason.trim())}
          >
            {busy && <InlineSpinner />}{" "}
            {freezing ? "Freeze wallet" : "Unfreeze wallet"}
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

export default FreezeWalletDialog;
