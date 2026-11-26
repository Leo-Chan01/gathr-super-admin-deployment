"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronDown, Download, Plus } from "lucide-react";
import { Liveline, type LivelinePoint } from "liveline";
import DisbursalDialog from "./DisbursalDialog";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import { getWalletStatement, listWalletPayouts } from "../../lib/api/wallet";
import { formatMoney, num, str } from "../../lib/api/adapters";
import { errorMessage } from "../../lib/api/client";
import type { Raw } from "../../lib/api/types";
import { useResource } from "../../lib/hooks/useResource";
import { daysAgo, downloadText, isoDay } from "../../lib/download";
import styles from "./PayoutOverview.module.css";

const RANGES = [
  { id: "7", label: "Last 7 days", days: 7 },
  { id: "30", label: "Last 30 days", days: 30 },
  { id: "90", label: "Last 90 days", days: 90 },
] as const;

type RangeId = (typeof RANGES)[number]["id"];
type Metric = "amount" | "transactions" | null;

const DAY_SECS = 60 * 60 * 24;
/** 100 is the API's max page size; 10 pages covers busy 90-day ranges. */
const PAGE_LIMIT = 100;
const MAX_PAGES = 10;

interface Series {
  amount: LivelinePoint[];
  transactions: LivelinePoint[];
  currency: string;
  /** True when the range had more payouts than we fetched. */
  truncated: boolean;
}

const startOfDay = (date: Date) =>
  Math.floor(
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() /
      1000,
  );

/** Completed payouts per day, from GET /admin/wallet/payouts. */
const loadSeries = async (
  days: number,
  signal: AbortSignal,
): Promise<Series> => {
  const from = daysAgo(days - 1);
  const rows: Raw[] = [];
  let page = 1;
  let hasNext = true;
  while (hasNext && page <= MAX_PAGES) {
    const result = await listWalletPayouts(
      {
        page,
        limit: PAGE_LIMIT,
        from: isoDay(from),
        to: isoDay(new Date()),
      },
      { signal },
    );
    rows.push(...result.items);
    hasNext = result.meta.hasNext;
    page += 1;
  }

  const first = startOfDay(from);
  const amount = Array.from({ length: days }, () => 0);
  const count = Array.from({ length: days }, () => 0);
  let currency = "NGN";
  for (const row of rows) {
    if (str(row, "status")?.toUpperCase() !== "COMPLETED") continue;
    const when = new Date(str(row, "processedAt", "createdAt") ?? "");
    if (Number.isNaN(when.getTime())) continue;
    const index = Math.round((startOfDay(when) - first) / DAY_SECS);
    if (index < 0 || index >= days) continue;
    amount[index] += num(row, "netAmount", "amount") ?? 0;
    count[index] += 1;
    currency = str(row, "currency") ?? currency;
  }

  const toPoints = (values: number[]) =>
    values.map((value, index) => ({ time: first + index * DAY_SECS, value }));
  return {
    amount: toPoints(amount),
    transactions: toPoints(count),
    currency,
    truncated: hasNext,
  };
};

export const PayoutOverview: React.FC = () => {
  const [rangeId, setRangeId] = useState<RangeId>("30");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [metric, setMetric] = useState<Metric>("amount");
  const [disbursalOpen, setDisbursalOpen] = useState(false);
  const rangeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!rangeRef.current?.contains(event.target as Node))
        setRangeOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const range = RANGES.find((item) => item.id === rangeId) ?? RANGES[1];
  const series = useResource(
    (signal) => loadSeries(range.days, signal),
    [range.days],
  );
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const chart = useMemo(() => {
    const amountPoints = series.data?.amount ?? [];
    const transactionPoints = series.data?.transactions ?? [];
    return {
      amountPoints,
      transactionPoints,
      amountValue: amountPoints[amountPoints.length - 1]?.value ?? 0,
      transactionValue:
        transactionPoints[transactionPoints.length - 1]?.value ?? 0,
    };
  }, [series.data]);

  const currency = series.data?.currency ?? "NGN";
  const formatValue = (value: number) =>
    metric === "transactions"
      ? Math.round(value).toLocaleString("en-US")
      : formatMoney(value, currency, true);

  const todaySecs = startOfDay(new Date());
  const formatTime = (time: number) => {
    const label = new Date(time * 1000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    if (Math.abs(time - todaySecs) < DAY_SECS / 2) return `${label} (Today)`;
    return label;
  };

  /** Platform ledger statement (CSV) for the selected range. */
  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    const from = isoDay(daysAgo(range.days - 1));
    const to = isoDay(new Date());
    try {
      downloadText(
        await getWalletStatement({ from, to }),
        `wallet-statement-${from}-to-${to}.csv`,
      );
    } catch (err) {
      setDownloadError(errorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className={styles.container}>
      <div className={styles.toolbar}>
        <div className={styles.rangeWrap} ref={rangeRef}>
          <button
            type="button"
            className={styles.rangeButton}
            aria-expanded={rangeOpen}
            onClick={() => setRangeOpen((open) => !open)}
          >
            <Calendar className={styles.toolbarIcon} />
            Time range: {range.label}
            <ChevronDown className={styles.toolbarIcon} />
          </button>
          {rangeOpen && (
            <ul className={styles.rangeMenu}>
              {RANGES.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`${styles.rangeOption} ${item.id === rangeId ? styles.rangeOptionActive : ""}`}
                    onClick={() => {
                      setRangeId(item.id);
                      setRangeOpen(false);
                    }}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.toolbarActions}>
          <button
            type="button"
            className={styles.statementButton}
            onClick={handleDownload}
            disabled={downloading}
          >
            {downloading ? (
              <InlineSpinner />
            ) : (
              <Download className={styles.toolbarIcon} />
            )}
            Download Statement
          </button>
          <button
            type="button"
            className={styles.disbursalButton}
            onClick={() => setDisbursalOpen(true)}
          >
            <Plus className={styles.toolbarIcon} />
            New Disbursal
          </button>
        </div>
      </div>

      <div className={styles.overviewHead}>
        <div>
          <h2 className={styles.title}>Payouts Overview</h2>
          <p className={styles.subtitle}>
            Completed payouts per day over the selected period
          </p>
        </div>

        <div className={styles.overviewTools}>
          <div className={styles.legend}>
            <span
              className={`${styles.legendItem} ${metric === "transactions" ? styles.legendMuted : ""}`}
            >
              <span className={`${styles.dot} ${styles.dotAmount}`} />
              Amount sent
            </span>
            <span
              className={`${styles.legendItem} ${metric === "amount" ? styles.legendMuted : ""}`}
            >
              <span className={`${styles.dot} ${styles.dotTransactions}`} />
              Payouts
            </span>
          </div>
          <div className={styles.toggle} role="group" aria-label="Chart metric">
            <button
              type="button"
              className={metric === "amount" ? styles.toggleActive : ""}
              aria-pressed={metric === "amount"}
              onClick={() =>
                setMetric((current) => (current === "amount" ? null : "amount"))
              }
            >
              Amount
            </button>
            <button
              type="button"
              className={metric === "transactions" ? styles.toggleActive : ""}
              aria-pressed={metric === "transactions"}
              onClick={() =>
                setMetric((current) =>
                  current === "transactions" ? null : "transactions",
                )
              }
            >
              Transactions
            </button>
          </div>
        </div>
      </div>

      {downloadError && <ErrorState message={downloadError} compact />}
      {series.error && (
        <ErrorState message={series.error} onRetry={series.reload} compact />
      )}
      {series.data?.truncated && (
        <p className={styles.subtitle}>
          Showing the most recent {PAGE_LIMIT * MAX_PAGES} payouts in this
          range.
        </p>
      )}

      <div className={styles.chart} aria-busy={series.loading}>
        <Liveline
          key={metric ?? "both"}
          data={
            metric === "transactions"
              ? chart.transactionPoints
              : chart.amountPoints
          }
          value={
            metric === "transactions"
              ? chart.transactionValue
              : chart.amountValue
          }
          series={
            metric === null
              ? [
                  {
                    id: "amount",
                    label: "Amount sent",
                    color: "#ef4b45",
                    data: chart.amountPoints,
                    value: chart.amountValue,
                  },
                  {
                    id: "transactions",
                    label: "Transactions",
                    color: "#5b8def",
                    data: chart.transactionPoints,
                    value: chart.transactionValue,
                  },
                ]
              : undefined
          }
          theme="light"
          color={metric === "transactions" ? "#5b8def" : "#ef4b45"}
          fill
          grid
          scrub
          badge={false}
          momentum={false}
          pulse={false}
          window={range.days * DAY_SECS}
          formatValue={formatValue}
          formatTime={formatTime}
          padding={{ top: 16, right: 16, bottom: 28, left: 8 }}
          style={{ height: 280 }}
        />
      </div>
      <DisbursalDialog
        open={disbursalOpen}
        onClose={() => setDisbursalOpen(false)}
        onSent={series.reload}
      />
    </section>
  );
};

export default PayoutOverview;
