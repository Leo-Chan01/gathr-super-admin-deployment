"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import styles from "./DisbursalDialog.module.css";
import UserAvatar from "../common/UserAvatar";
import {
  createDisbursal,
  finalizePayoutOtp,
  listBanks,
  listWalletAccounts,
  resolveBankAccount,
} from "../../lib/api/wallet";
import {
  needsOtp,
  resolvedAccountName,
  toBanks,
  toWalletAccount,
  type Bank,
  type WalletAccount,
} from "../../lib/api/walletAdapters";
import { str } from "../../lib/api/adapters";
import { errorMessage } from "../../lib/api/client";
import { useResource } from "../../lib/hooks/useResource";

type Step = "choose" | "send" | "amount" | "otp" | "success";

const formatMoney = (cents: number) =>
  (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const symbolFor = (currency: string) =>
  ({ NGN: "₦", USD: "$", GBP: "£", EUR: "€" })[currency] ?? `${currency} `;

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

interface DisbursalDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called after a disbursal is created, so totals can refresh. */
  onSent?: () => void;
}

export const DisbursalDialog: React.FC<DisbursalDialogProps> = ({
  open,
  onClose,
  onSent,
}) => {
  const titleId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const bankRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const [rendered, setRendered] = useState(open);
  const [step, setStep] = useState<Step>("choose");
  const [shellHeight, setShellHeight] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [wallet, setWallet] = useState<WalletAccount | null>(null);
  const [bankQuery, setBankQuery] = useState("");
  const [bank, setBank] = useState<Bank | null>(null);
  const [bankOpen, setBankOpen] = useState(false);
  const [account, setAccount] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountChecking, setAccountChecking] = useState(false);
  const [amountCents, setAmountCents] = useState(0);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [payoutId, setPayoutId] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  /** Reused while the same transfer is retried, so it isn't sent twice. */
  const idempotencyKey = useRef(newKey());
  const actionToken = useRef(0);

  if (open && !rendered) setRendered(true);

  // Debounce the wallet search.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const wallets = useResource(
    async (signal) =>
      rendered && search
        ? (
            await listWalletAccounts({ search, limit: 8 }, { signal })
          ).items.map(toWalletAccount)
        : [],
    [rendered, search],
  );

  // Bank list loads once, when the bank step is first reached.
  const needBanks = rendered && step !== "choose";
  const banks = useResource(
    async (signal) => (needBanks ? toBanks(await listBanks({ signal })) : []),
    [needBanks],
  );
  const bankMatches = useMemo(() => {
    const term = bankQuery.trim().toLowerCase();
    const list = banks.data ?? [];
    return (
      term
        ? list.filter((item) => item.name.toLowerCase().includes(term))
        : list
    ).slice(0, 50);
  }, [banks.data, bankQuery]);

  useEffect(() => {
    if (open || !rendered) return;
    actionToken.current += 1;
    const timer = window.setTimeout(() => {
      setRendered(false);
      setStep("choose");
      setQuery("");
      setSearch("");
      setWallet(null);
      setBankQuery("");
      setBank(null);
      setBankOpen(false);
      setAccount("");
      setAccountName("");
      setAccountError(null);
      setAccountChecking(false);
      setAmountCents(0);
      setAmountError(null);
      setSending(false);
      setPayoutId(null);
      setOtp("");
      setOtpError(null);
      setShellHeight(null);
      idempotencyKey.current = newKey();
    }, 280);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!rendered) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !sending) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rendered, sending, onClose]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      if (step === "choose") searchRef.current?.focus();
      if (step === "send") bankRef.current?.focus();
      if (step === "amount") amountRef.current?.focus();
      if (step === "otp") otpRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, step]);

  useEffect(() => {
    const node = contentRef.current;
    if (!node || !rendered) return;
    const measure = () => {
      const next = Math.min(node.scrollHeight, window.innerHeight - 48);
      setShellHeight(next);
    };
    const observer = new ResizeObserver(() => measure());
    observer.observe(node);
    const frame = window.requestAnimationFrame(measure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [rendered, step]);

  if (!rendered || typeof document === "undefined") return null;

  const closing = !open;
  const currency = wallet?.currency ?? "NGN";
  const symbol = symbolFor(currency);
  const balanceCents =
    wallet?.balance !== undefined ? Math.round(wallet.balance * 100) : null;
  const searching = query.trim() !== search || wallets.loading;

  const go = (next: Step) => {
    setBankOpen(false);
    setStep(next);
  };

  /** Any change to who/where/how much makes this a new transfer. */
  const freshTransfer = () => {
    idempotencyKey.current = newKey();
  };

  const selectWallet = (next: WalletAccount) => {
    if (next.isLocked) return;
    setWallet(next);
    setAmountCents(0);
    setAmountError(null);
    freshTransfer();
    go("send");
  };

  const selectBank = (next: Bank) => {
    setBank(next);
    setBankQuery(next.name);
    setBankOpen(false);
    setAccountName("");
    setAccountError(null);
    freshTransfer();
  };

  const submitAccount = async () => {
    if (accountChecking) return;
    if (accountName) {
      go("amount");
      return;
    }
    if (!bank) {
      setAccountError("Choose a bank from the list");
      return;
    }
    if (account.length !== 10) {
      setAccountError("Enter the 10-digit account number");
      return;
    }
    const token = actionToken.current + 1;
    actionToken.current = token;
    setAccountChecking(true);
    setAccountError(null);
    try {
      const resolved = await resolveBankAccount(bank.code, account);
      if (token !== actionToken.current) return;
      const name = resolvedAccountName(resolved);
      if (!name) throw new Error("Bank account not found");
      setAccountName(name);
    } catch (err) {
      if (token !== actionToken.current) return;
      setAccountError(errorMessage(err) || "Bank account not found");
    } finally {
      if (token === actionToken.current) setAccountChecking(false);
    }
  };

  const submitAmount = async () => {
    if (sending || !wallet || !bank || !accountName) return;
    if (amountCents <= 0) {
      setAmountError("Enter an amount");
      return;
    }
    if (balanceCents !== null && amountCents > balanceCents) {
      setAmountError("Amount exceeds the wallet balance");
      return;
    }
    const token = actionToken.current + 1;
    actionToken.current = token;
    setAmountError(null);
    setSending(true);
    try {
      const result = await createDisbursal({
        walletId: wallet.id,
        communityId: wallet.communityId,
        idempotencyKey: idempotencyKey.current,
        amount: amountCents / 100,
        currency,
        bankName: bank.name,
        bankCode: bank.code,
        bankAccountNumber: account,
        bankAccountName: accountName,
        paymentProvider: "PAYSTACK",
      });
      if (token !== actionToken.current) return;
      onSent?.();
      const id = str(result, "id", "payout.id", "payoutId");
      setPayoutId(id ?? null);
      go(needsOtp(result) && id ? "otp" : "success");
    } catch (err) {
      if (token !== actionToken.current) return;
      setAmountError(errorMessage(err));
    } finally {
      if (token === actionToken.current) setSending(false);
    }
  };

  const submitOtp = async () => {
    if (sending || !payoutId || otp.length < 4) return;
    setSending(true);
    setOtpError(null);
    try {
      await finalizePayoutOtp(payoutId, otp);
      go("success");
    } catch (err) {
      setOtpError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const onAmountKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key >= "0" && event.key <= "9") {
      event.preventDefault();
      setAmountError(null);
      freshTransfer();
      setAmountCents((current) =>
        Math.min(current * 10 + Number(event.key), 999_999_999_99),
      );
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      setAmountError(null);
      freshTransfer();
      setAmountCents((current) => Math.floor(current / 10));
      return;
    }
    if (event.key === "Enter") submitAmount();
  };

  const recipientFirstName = accountName.split(" ")[0] || "The recipient";

  return createPortal(
    <div
      className={`${styles.overlay} ${closing ? styles.overlayOut : styles.overlayIn}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !sending) onClose();
      }}
    >
      <div
        className={`${styles.shell} ${closing ? styles.shellOut : styles.shellIn}`}
        style={shellHeight ? { height: shellHeight } : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div key={step} ref={contentRef} className={styles.view}>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="Close"
          >
            <X className={styles.closeIcon} />
          </button>

          {step === "choose" && (
            <div className={styles.step}>
              <Image
                src="/images/Person-Illustration.png"
                alt=""
                width={148}
                height={148}
                className={styles.personArt}
              />
              <h2 id={titleId} className={styles.title}>
                Choose source wallet
              </h2>
              <p className={styles.subtitle}>
                Search for the wallet the money comes out of, by owner, campaign
                or community name
              </p>
              <input
                ref={searchRef}
                className={styles.search}
                value={query}
                aria-label="Search wallets"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  const first = wallets.data?.find((item) => !item.isLocked);
                  if (event.key === "Enter" && !searching && first)
                    selectWallet(first);
                }}
              />
              {query.trim() && searching && (
                <div
                  className={styles.results}
                  aria-busy="true"
                  aria-live="polite"
                >
                  <p className={styles.loadingLabel}>Searching wallets</p>
                  {[0, 1, 2].map((item) => (
                    <div key={item} className={styles.skeletonRow}>
                      <span className={styles.skeletonAvatar} />
                      <span
                        className={
                          item === 1
                            ? styles.skeletonLineShort
                            : styles.skeletonLine
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
              {query.trim() && !searching && (
                <ul className={styles.results}>
                  {wallets.error ? (
                    <li className={styles.emptyResult}>{wallets.error}</li>
                  ) : !wallets.data?.length ? (
                    <li className={styles.emptyResult}>No wallets found</li>
                  ) : (
                    wallets.data.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={styles.result}
                          onClick={() => selectWallet(item)}
                          disabled={item.isLocked}
                          title={
                            item.isLocked ? "This wallet is frozen" : undefined
                          }
                        >
                          <UserAvatar
                            src={item.avatarUrl}
                            imageClassName={styles.resultAvatar}
                            fallback={
                              <span className={styles.resultAvatarEmpty} />
                            }
                          />
                          <span className={styles.resultText}>
                            <span>{item.ownerName}</span>
                            <span className={styles.resultMeta}>
                              {item.kind} wallet ·{" "}
                              {item.isLocked
                                ? "Frozen"
                                : `${symbolFor(item.currency)}${formatMoney(
                                    Math.round((item.balance ?? 0) * 100),
                                  )}`}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
              <button type="button" className={styles.cancel} onClick={onClose}>
                Cancel
              </button>
            </div>
          )}

          {step === "send" && wallet && (
            <div className={styles.step}>
              <Image
                src="/images/PaperPlane-Illustration.png"
                alt=""
                width={168}
                height={96}
                className={styles.planeArt}
              />
              <h2 id={titleId} className={styles.title}>
                Send from
              </h2>
              <div className={styles.recipient}>
                <UserAvatar
                  src={wallet.avatarUrl}
                  imageClassName={styles.recipientAvatar}
                  fallback={<span className={styles.recipientAvatarEmpty} />}
                />
                <span>
                  {wallet.ownerName} · {wallet.kind}
                </span>
              </div>
              <p className={styles.subtitle}>
                Enter the bank account to send to. We check the account name
                with the bank before you continue.
              </p>
              <div className={styles.formCard}>
                <label
                  className={styles.fieldLabel}
                  htmlFor={`${titleId}-bank`}
                >
                  Bank name
                </label>
                <div className={styles.bankField}>
                  <input
                    id={`${titleId}-bank`}
                    ref={bankRef}
                    className={styles.fieldInput}
                    role="combobox"
                    aria-controls={`${titleId}-banks`}
                    aria-expanded={bankOpen && !bank}
                    aria-autocomplete="list"
                    autoComplete="off"
                    placeholder={
                      banks.loading ? "Loading banks…" : "Search banks"
                    }
                    value={bankQuery}
                    disabled={accountChecking}
                    onFocus={() => setBankOpen(true)}
                    onChange={(event) => {
                      setBankQuery(event.target.value);
                      setBank(null);
                      setAccountName("");
                      setBankOpen(true);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && bankMatches[0]) {
                        event.preventDefault();
                        selectBank(bankMatches[0]);
                      }
                    }}
                  />
                  {bankOpen && !bank && (
                    <ul
                      id={`${titleId}-banks`}
                      className={styles.bankMenu}
                      role="listbox"
                    >
                      {banks.error ? (
                        <li className={styles.emptyResult}>{banks.error}</li>
                      ) : bankMatches.length === 0 ? (
                        <li className={styles.emptyResult}>
                          {banks.loading
                            ? "Loading banks…"
                            : "No matching bank"}
                        </li>
                      ) : (
                        bankMatches.map((item) => (
                          <li key={item.code}>
                            <button
                              type="button"
                              className={styles.bankOption}
                              onClick={() => selectBank(item)}
                            >
                              {item.name}
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
                <label
                  className={styles.fieldLabel}
                  htmlFor={`${titleId}-account`}
                >
                  Account number
                </label>
                <input
                  id={`${titleId}-account`}
                  className={styles.fieldInput}
                  inputMode="numeric"
                  value={account}
                  disabled={accountChecking}
                  onChange={(event) => {
                    setAccount(
                      event.target.value.replace(/[^\d]/g, "").slice(0, 10),
                    );
                    setAccountName("");
                    setAccountError(null);
                    freshTransfer();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submitAccount();
                  }}
                />
                {accountName && (
                  <p className={styles.resolved}>
                    <CheckCircle2 className={styles.resolvedIcon} />
                    {accountName}
                  </p>
                )}
              </div>
              {accountError && (
                <p className={styles.formError} role="alert">
                  <AlertTriangle className={styles.errorIcon} />
                  {accountError}
                </p>
              )}
              <button
                type="button"
                className={styles.continue}
                onClick={submitAccount}
                disabled={accountChecking}
              >
                {accountChecking && (
                  <span className={styles.spinner} aria-hidden="true" />
                )}
                {accountChecking
                  ? "Checking account"
                  : accountName
                    ? "Continue"
                    : "Verify account"}
              </button>
              <button
                type="button"
                className={styles.cancel}
                onClick={() => go("choose")}
                disabled={accountChecking}
              >
                Change wallet
              </button>
            </div>
          )}

          {step === "amount" && (
            <div className={styles.step}>
              <Image
                src="/images/Money-Illustration.png"
                alt=""
                width={120}
                height={96}
                className={styles.moneyArt}
              />
              <h2 id={titleId} className={styles.title}>
                Enter amount
              </h2>
              <p className={styles.subtitle}>
                Sending to {accountName} · {bank?.name} · {account}
              </p>
              <label className={styles.amountRow}>
                <span className={styles.dollar}>{symbol}</span>
                <input
                  ref={amountRef}
                  className={`${styles.amountField} ${amountCents === 0 ? styles.amountMuted : ""}`}
                  value={formatMoney(amountCents)}
                  inputMode="decimal"
                  aria-label="Transfer amount"
                  readOnly
                  style={{
                    width: `${Math.max(4, formatMoney(amountCents).length)}ch`,
                  }}
                  onKeyDown={onAmountKeyDown}
                />
              </label>
              {balanceCents !== null && (
                <p className={styles.balance}>
                  Wallet balance: {symbol}
                  {formatMoney(balanceCents)}
                </p>
              )}
              {amountError && (
                <p className={styles.formError} role="alert">
                  <AlertTriangle className={styles.errorIcon} />
                  {amountError}
                </p>
              )}
              <button
                type="button"
                className={styles.continue}
                onClick={submitAmount}
                disabled={sending}
              >
                {sending && (
                  <span className={styles.spinner} aria-hidden="true" />
                )}
                {sending ? "Sending transfer" : "Send"}
              </button>
              <button
                type="button"
                className={styles.cancel}
                onClick={() => go("send")}
                disabled={sending}
              >
                Change account
              </button>
            </div>
          )}

          {step === "otp" && (
            <div className={styles.step}>
              <h2 id={titleId} className={styles.title}>
                Enter transfer OTP
              </h2>
              <p className={styles.subtitle}>
                Paystack is holding this transfer until you enter the one-time
                code sent to the business account owner.
              </p>
              <input
                ref={otpRef}
                className={`${styles.fieldInput} ${styles.otpField}`}
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label="Transfer OTP"
                maxLength={8}
                value={otp}
                onChange={(event) => {
                  setOtp(event.target.value.replace(/\D/g, ""));
                  setOtpError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submitOtp();
                }}
              />
              {otpError && (
                <p className={styles.formError} role="alert">
                  <AlertTriangle className={styles.errorIcon} />
                  {otpError}
                </p>
              )}
              <button
                type="button"
                className={styles.continue}
                onClick={submitOtp}
                disabled={sending || otp.length < 4}
              >
                {sending && (
                  <span className={styles.spinner} aria-hidden="true" />
                )}
                {sending ? "Confirming" : "Confirm transfer"}
              </button>
              <button
                type="button"
                className={styles.cancel}
                onClick={onClose}
                disabled={sending}
              >
                Do this later
              </button>
            </div>
          )}

          {step === "success" && (
            <div className={`${styles.step} ${styles.successStep}`}>
              <Image
                src="/images/Checkmark-Illustration.png"
                alt=""
                width={132}
                height={112}
                className={styles.checkArt}
              />
              <h2 id={titleId} className={styles.title}>
                Transfer started
              </h2>
              <p className={styles.successCopy}>
                {recipientFirstName}&apos;s funds are on their way. Follow it
                under Withdrawal requests → Processing.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default DisbursalDialog;
