"use client";

import React, { useState } from "react";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import { getCommission, updateCommission } from "@/app/lib/api/wallet";
import { toCommission } from "@/app/lib/api/walletAdapters";
import { formatMoney } from "@/app/lib/api/adapters";
import { errorMessage } from "@/app/lib/api/client";
import { useResource } from "@/app/lib/hooks/useResource";
import type { Commission, FeeBearer } from "@/app/lib/api/types";
import styles from "./AdminConfig.module.css";

const BEARERS: { id: FeeBearer; label: string; hint: string }[] = [
  {
    id: "RECIPIENT",
    label: "Recipient pays",
    hint: "The fee comes out of the payout.",
  },
  {
    id: "PLATFORM",
    label: "Platform absorbs",
    hint: "The recipient gets the full amount.",
  },
];

const EXAMPLE = 10_000;

/** Platform fee on payouts: GET/PATCH /admin/wallet/commission. */
export const CommissionSettings: React.FC = () => {
  const current = useResource(
    (signal) => getCommission({ signal }).then(toCommission),
    [],
  );
  if (current.error)
    return <ErrorState message={current.error} onRetry={current.reload} />;
  if (current.loading && current.data === undefined)
    return (
      <p className={styles.muted}>
        <InlineSpinner /> Loading commission…
      </p>
    );
  return (
    <Form
      initial={current.data ?? { percentage: 0, feeBearer: "RECIPIENT" }}
      onSaved={(saved) => current.mutate(() => saved)}
    />
  );
};

const Form: React.FC<{
  initial: Commission;
  onSaved: (saved: Commission) => void;
}> = ({ initial, onSaved }) => {
  const [percentage, setPercentage] = useState(String(initial.percentage));
  const [feeBearer, setFeeBearer] = useState<FeeBearer>(initial.feeBearer);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const value = Number(percentage);
  const valid =
    percentage.trim() !== "" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100;
  const dirty =
    valid && (value !== initial.percentage || feeBearer !== initial.feeBearer);
  const fee = valid ? (EXAMPLE * value) / 100 : 0;

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const next: Commission = { percentage: value, feeBearer };
      await updateCommission(next);
      onSaved(next);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        The fee Gathr charges on every payout from a wallet.
      </p>

      <label className={styles.field}>
        <span className={styles.label}>Commission rate</span>
        <span className={styles.suffixInput}>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step={0.1}
            value={percentage}
            onChange={(event) => {
              setPercentage(event.target.value);
              setSaved(false);
            }}
            aria-invalid={!valid}
          />
          <span aria-hidden="true">%</span>
        </span>
        {!valid && (
          <span className={styles.fieldError}>
            Enter a value from 0 to 100.
          </span>
        )}
      </label>

      <fieldset className={styles.field}>
        <legend className={styles.label}>Who pays the fee</legend>
        <div className={styles.segmented}>
          {BEARERS.map((option) => (
            <label
              key={option.id}
              className={`${styles.segment} ${feeBearer === option.id ? styles.segmentActive : ""}`}
            >
              <input
                type="radio"
                name="fee-bearer"
                className={styles.srOnly}
                checked={feeBearer === option.id}
                onChange={() => {
                  setFeeBearer(option.id);
                  setSaved(false);
                }}
              />
              <strong>{option.label}</strong>
              <span>{option.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {valid && (
        <p className={styles.example}>
          On a {formatMoney(EXAMPLE, "NGN")} withdrawal the fee is{" "}
          <strong>{formatMoney(fee, "NGN")}</strong>.{" "}
          {feeBearer === "RECIPIENT" ? (
            <>
              The recipient receives{" "}
              <strong>{formatMoney(EXAMPLE - fee, "NGN")}</strong>.
            </>
          ) : (
            <>The recipient receives the full {formatMoney(EXAMPLE, "NGN")}.</>
          )}
        </p>
      )}

      {error && <ErrorState message={error} compact />}

      <div className={styles.actions}>
        {saved && <span className={styles.savedNote}>Saved</span>}
        <button
          type="button"
          className={styles.primary}
          onClick={save}
          disabled={!dirty || saving}
        >
          {saving && <InlineSpinner />} Save changes
        </button>
      </div>
    </div>
  );
};

export default CommissionSettings;
