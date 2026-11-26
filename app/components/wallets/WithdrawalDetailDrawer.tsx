"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  KeyRound,
  Send,
  X,
} from "lucide-react";
import UserAvatar from "../common/UserAvatar";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import { getUser, getWithdrawal } from "../../lib/api/admin";
import {
  approvePayout,
  finalizePayoutOtp,
  getPayoutStatement,
  rejectPayout,
  retryPayout,
  syncPayout,
} from "../../lib/api/wallet";
import { needsOtp } from "../../lib/api/walletAdapters";
import {
  avatarOf,
  categoryFromUserType,
  isObject,
  str,
  toWithdrawalDetail,
  userName,
} from "../../lib/api/adapters";
import { errorMessage } from "../../lib/api/client";
import { useResource } from "../../lib/hooks/useResource";
import { downloadText } from "../../lib/download";
import drawer from "../dashboard/KYCDetailDrawer.module.css";
import styles from "../common/DetailRows.module.css";
import local from "./WithdrawalDetailDrawer.module.css";

const REJECT_REASONS = [
  "Account name doesn't match the wallet owner",
  "Bank details are invalid",
  "Suspicious activity on this wallet",
  "Funds are under review or disputed",
  "Other",
];

type Mode = "idle" | "confirm" | "reject" | "otp";
type Busy = "approve" | "reject" | "sync" | "retry" | "otp" | "statement";

interface WithdrawalDetailDrawerProps {
  withdrawalId: string | null;
  onClose: () => void;
  /** Called after a status change so the list behind can refresh. */
  onChanged?: () => void;
}

export const WithdrawalDetailDrawer: React.FC<WithdrawalDetailDrawerProps> = ({
  withdrawalId,
  onClose,
  onChanged,
}) => {
  if (!withdrawalId) return null;
  return (
    <Panel
      key={withdrawalId}
      withdrawalId={withdrawalId}
      onClose={onClose}
      onChanged={onChanged}
    />
  );
};

const Panel: React.FC<{
  withdrawalId: string;
  onClose: () => void;
  onChanged?: () => void;
}> = ({ withdrawalId, onClose, onChanged }) => {
  const withdrawal = useResource(
    (signal) =>
      getWithdrawal(withdrawalId, { signal }).then(toWithdrawalDetail),
    [withdrawalId],
  );
  const detail = withdrawal.data;
  const status = detail?.status ?? "";

  const [mode, setMode] = useState<Mode>("idle");
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedReason, setSelectedReason] = useState("");
  const [otherReason, setOtherReason] = useState("");
  const [otp, setOtp] = useState("");
  const reason =
    selectedReason === "Other" ? otherReason.trim() : selectedReason;

  // Payout records may only carry `requestedById`; look the requester up.
  const requesterId = detail?.requesterId;
  const requester = useResource(
    (signal) =>
      requesterId
        ? getUser(requesterId, { signal })
            .then((raw) => (isObject(raw.user) ? raw.user : raw))
            .catch(() => undefined)
        : Promise.resolve(undefined),
    [requesterId],
  );
  const header = detail && {
    ...detail.item,
    ...(requester.data && {
      name: userName(requester.data),
      category: categoryFromUserType(str(requester.data, "userType")),
      avatarUrl: avatarOf(requester.data),
    }),
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  /** Runs an action, then refreshes this drawer and the list behind it. */
  const run = async (
    kind: Busy,
    action: () => Promise<unknown>,
    done: (result: unknown) => void,
  ) => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      const result = await action();
      done(result);
      withdrawal.reload();
      onChanged?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const approve = () =>
    run(
      "approve",
      () => approvePayout(withdrawalId),
      (result) => {
        if (needsOtp(result)) {
          setMode("otp");
          setNotice(
            "Approved. The provider is holding the transfer for an OTP. Enter it below to release the funds.",
          );
        } else {
          setMode("idle");
          setNotice("Payout approved. The bank transfer has been started.");
        }
      },
    );

  const reject = () => {
    if (!reason) return;
    run(
      "reject",
      () => rejectPayout(withdrawalId, reason),
      () => {
        setMode("idle");
        setNotice("Request rejected. The funds stay in the wallet.");
      },
    );
  };

  const sync = () =>
    run(
      "sync",
      () => syncPayout(withdrawalId),
      (result) => {
        if (needsOtp(result)) setMode("otp");
        setNotice("Status refreshed from the payment provider.");
      },
    );

  const retry = () =>
    run(
      "retry",
      () => retryPayout(withdrawalId),
      (result) => {
        if (needsOtp(result)) setMode("otp");
        setNotice("Transfer sent to the provider again.");
      },
    );

  const submitOtp = () => {
    const code = otp.trim();
    if (!code) return;
    run(
      "otp",
      () => finalizePayoutOtp(withdrawalId, code),
      () => {
        setMode("idle");
        setOtp("");
        setNotice("OTP accepted. The transfer is being completed.");
      },
    );
  };

  const downloadStatement = async () => {
    setBusy("statement");
    setError(null);
    try {
      downloadText(
        await getPayoutStatement(withdrawalId),
        `payout-${withdrawalId}.csv`,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const disabled = busy !== null;
  const closeSafely = () => {
    if (!busy) onClose();
  };

  return (
    <div className={drawer.overlay} onClick={closeSafely}>
      <div
        className={drawer.drawer}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Withdrawal request"
      >
        <div className={drawer.header}>
          <div className={drawer.headerLeft}>
            <UserAvatar src={header?.avatarUrl} imageClassName={drawer.logo} />
            <div className={drawer.headerInfo}>
              <h2 className={drawer.title}>
                {header?.name ?? "Withdrawal request"}
              </h2>
              {header && (
                <div className={drawer.metaRow}>
                  <span className={drawer.badge}>{header.category}</span>
                  <span className={drawer.bullet}>•</span>
                  <span className={drawer.timeAgo}>{header.timeAgo}</span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            className={drawer.closeButton}
            onClick={closeSafely}
            aria-label="Close drawer"
          >
            <X className={drawer.closeIcon} />
          </button>
        </div>

        {withdrawal.loading && !detail && (
          <div className={styles.loading} aria-busy="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        )}
        {withdrawal.error && (
          <ErrorState message={withdrawal.error} onRetry={withdrawal.reload} />
        )}

        {notice && (
          <div
            className={`${drawer.notice} ${drawer.noticeInfo}`}
            role="status"
          >
            <CheckCircle2 className={drawer.noticeIcon} aria-hidden="true" />
            <p>{notice}</p>
          </div>
        )}

        {detail && (
          <>
            <dl className={styles.rows}>
              {detail.rows.map((row) => (
                <React.Fragment key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </React.Fragment>
              ))}
            </dl>
            {status && status !== "PENDING" && (
              <button
                type="button"
                className={local.linkButton}
                onClick={downloadStatement}
                disabled={disabled}
              >
                {busy === "statement" ? (
                  <InlineSpinner />
                ) : (
                  <Download aria-hidden="true" />
                )}
                Download payout statement
              </button>
            )}
          </>
        )}

        {mode === "confirm" && detail && (
          <div className={local.confirmCard}>
            <Send className={local.confirmIcon} aria-hidden="true" />
            <div>
              <h4 className={local.cardTitle}>
                Send {detail.netAmount} to this account?
              </h4>
              <p className={local.cardText}>{detail.bankLine}</p>
              <p className={local.cardText}>
                Approving starts the bank transfer through{" "}
                {detail.rows.find((row) => row.label === "Provider")?.value ??
                  "the provider"}
                . It can&apos;t be undone from here.
              </p>
            </div>
          </div>
        )}

        {mode === "reject" && (
          <div className={drawer.rejectCard}>
            <div className={drawer.rejectHeader}>
              <div className={drawer.alertIconCircle}>
                <AlertCircle className={drawer.alertIcon} />
              </div>
              <div className={drawer.rejectHeaderText}>
                <h4 className={drawer.rejectTitle}>Reject withdrawal</h4>
                <p className={drawer.rejectDesc}>
                  The requester sees this reason. The money stays in their
                  wallet.
                </p>
              </div>
            </div>
            <div className={drawer.reasonsRadioList} role="radiogroup">
              {REJECT_REASONS.map((option) => {
                const checked = selectedReason === option;
                return (
                  <label
                    key={option}
                    className={`${drawer.radioLabel} ${checked ? drawer.radioLabelSelected : ""}`}
                  >
                    <input
                      type="radio"
                      name="payout-reject-reason"
                      className={local.srOnly}
                      checked={checked}
                      onChange={() => setSelectedReason(option)}
                    />
                    <span
                      className={`${drawer.customRadio} ${checked ? drawer.customRadioChecked : ""}`}
                      aria-hidden="true"
                    >
                      {checked && <span className={drawer.radioInnerDot} />}
                    </span>
                    <span className={drawer.reasonText}>{option}</span>
                  </label>
                );
              })}
            </div>
            {selectedReason === "Other" && (
              <textarea
                className={drawer.otherReason}
                placeholder="Describe the reason…"
                value={otherReason}
                rows={3}
                onChange={(event) => setOtherReason(event.target.value)}
                aria-label="Rejection reason"
              />
            )}
          </div>
        )}

        {mode === "otp" && (
          <div className={local.confirmCard}>
            <KeyRound className={local.confirmIcon} aria-hidden="true" />
            <div className={local.otpBody}>
              <h4 className={local.cardTitle}>Enter transfer OTP</h4>
              <p className={local.cardText}>
                Paystack sent a one-time code to the business account owner.
              </p>
              <input
                className={local.otpInput}
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                maxLength={8}
                aria-label="Transfer OTP"
                onChange={(event) =>
                  setOtp(event.target.value.replace(/\D/g, ""))
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") submitOtp();
                }}
                autoFocus
              />
            </div>
          </div>
        )}

        {error && <ErrorState message={error} compact />}

        <div className={styles.spacer} />
        <div className={drawer.footerActions}>
          {mode === "confirm" ? (
            <>
              <Secondary onClick={() => setMode("idle")} disabled={disabled}>
                Back
              </Secondary>
              <button
                type="button"
                className={drawer.acceptButton}
                onClick={approve}
                disabled={disabled}
              >
                {busy === "approve" && <InlineSpinner />} Confirm & send
              </button>
            </>
          ) : mode === "reject" ? (
            <>
              <Secondary
                onClick={() => {
                  setMode("idle");
                  setSelectedReason("");
                  setError(null);
                }}
                disabled={disabled}
              >
                Cancel
              </Secondary>
              <button
                type="button"
                className={drawer.confirmRejectButton}
                onClick={reject}
                disabled={disabled || !reason}
              >
                {busy === "reject" && <InlineSpinner />} Reject request
              </button>
            </>
          ) : mode === "otp" ? (
            <>
              <Secondary onClick={() => setMode("idle")} disabled={disabled}>
                Later
              </Secondary>
              <button
                type="button"
                className={drawer.acceptButton}
                onClick={submitOtp}
                disabled={disabled || otp.length < 4}
              >
                {busy === "otp" && <InlineSpinner />} Submit OTP
              </button>
            </>
          ) : status === "PENDING" ? (
            <>
              <button
                type="button"
                className={drawer.rejectInitialButton}
                onClick={() => {
                  setNotice(null);
                  setMode("reject");
                }}
                disabled={disabled}
              >
                Reject
              </button>
              <button
                type="button"
                className={drawer.acceptButton}
                onClick={() => {
                  setNotice(null);
                  setMode("confirm");
                }}
                disabled={disabled}
              >
                Approve payout
              </button>
            </>
          ) : status === "PROCESSING" ? (
            <>
              <Secondary onClick={() => setMode("otp")} disabled={disabled}>
                Enter OTP
              </Secondary>
              <button
                type="button"
                className={drawer.acceptButton}
                onClick={sync}
                disabled={disabled}
              >
                {busy === "sync" && <InlineSpinner />} Check status
              </button>
            </>
          ) : status === "FAILED" ? (
            <>
              <Secondary onClick={sync} disabled={disabled}>
                {busy === "sync" && <InlineSpinner />} Check status
              </Secondary>
              <button
                type="button"
                className={drawer.acceptButton}
                onClick={retry}
                disabled={disabled}
              >
                {busy === "retry" && <InlineSpinner />} Retry payout
              </button>
            </>
          ) : (
            <Secondary onClick={closeSafely} disabled={disabled}>
              Close
            </Secondary>
          )}
        </div>
      </div>
    </div>
  );
};

const Secondary: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ onClick, disabled, children }) => (
  <button
    type="button"
    className={drawer.cancelRejectButton}
    onClick={onClick}
    disabled={disabled}
  >
    {children}
  </button>
);

export default WithdrawalDetailDrawer;
