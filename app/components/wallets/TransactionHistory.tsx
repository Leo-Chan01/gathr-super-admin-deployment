"use client";

import React, { useState } from "react";
import UserAvatar from "../common/UserAvatar";
import avatarStyles from "../dashboard/AvatarIllustration.module.css";
import { ErrorState, SkeletonGrid } from "../common/AsyncState";
import { listWalletTransactions } from "../../lib/api/wallet";
import { toLedgerRow, type LedgerRow } from "../../lib/api/walletAdapters";
import { formatMoney } from "../../lib/api/adapters";
import { useResource } from "../../lib/hooks/useResource";
import { daysAgo, isoDay } from "../../lib/download";
import {
  ListFooter,
  RangePicker,
  groupByDay,
  rangeById,
  type RangeId,
} from "./ListControls";
import styles from "./RequestsActivity.module.css";

const PAGE_SIZE = 12;

const signed = (row: LedgerRow) =>
  `${row.credit ? "+" : "-"}${formatMoney(row.amount, row.currency)}`;

/** Platform-wide wallet ledger from GET /admin/wallet/transactions. */
export const TransactionHistory: React.FC = () => {
  const [rangeId, setRangeId] = useState<RangeId>("30");
  const [page, setPage] = useState(1);
  const range = rangeById(rangeId);

  const ledger = useResource(
    async (signal) => {
      const result = await listWalletTransactions(
        {
          page,
          limit: PAGE_SIZE,
          from: isoDay(daysAgo(range.days)),
          to: isoDay(new Date()),
        },
        { signal },
      );
      return { items: result.items.map(toLedgerRow), meta: result.meta };
    },
    [page, range.days],
  );

  const items = ledger.data?.items ?? [];
  const meta = ledger.data?.meta;
  const groups = groupByDay(items, (row) => row.createdAt);

  return (
    <>
      <div className={styles.rangeRow}>
        <RangePicker
          value={rangeId}
          onChange={(id) => {
            setRangeId(id);
            setPage(1);
          }}
        />
      </div>

      {ledger.error ? (
        <ErrorState message={ledger.error} onRetry={ledger.reload} />
      ) : ledger.loading && !ledger.data ? (
        <SkeletonGrid count={3} height={150} className={styles.groups} />
      ) : groups.length === 0 ? (
        <p className={styles.empty}>No wallet activity in this range.</p>
      ) : (
        <div className={styles.groups} aria-busy={ledger.loading}>
          {groups.map(({ group, items: rows }) => (
            <div key={group}>
              <p className={styles.groupLabel}>{group}</p>
              <div className={styles.dayCard}>
                {rows.map((row) => (
                  <div key={row.id} className={styles.row}>
                    <span className={styles.rowLeft}>
                      <UserAvatar className={avatarStyles.round} />
                      <span className={styles.rowMain}>
                        <span className={styles.rowName}>{row.title}</span>
                        {row.owner && (
                          <span className={styles.rowMeta}>{row.owner}</span>
                        )}
                      </span>
                    </span>
                    <span className={styles.rowRight}>
                      {row.outcome !== "success" && (
                        <span
                          className={`${styles.pill} ${row.outcome === "failed" ? styles.pillBad : styles.pillWarn}`}
                        >
                          {row.outcome === "failed" ? "Failed" : "Pending"}
                        </span>
                      )}
                      <span
                        className={`${styles.amount} ${
                          row.outcome === "failed"
                            ? styles.failed
                            : row.credit
                              ? styles.credit
                              : styles.neutral
                        }`}
                      >
                        {signed(row)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {meta && meta.totalItems > 0 && (
        <ListFooter
          shown={items.length}
          total={meta.totalItems}
          page={page}
          pageCount={meta.totalPages}
          onPage={setPage}
          label="Transaction pages"
        />
      )}
    </>
  );
};

export default TransactionHistory;
