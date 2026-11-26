"use client";

import React, { useState } from "react";
import WithdrawalCard from "../dashboard/WithdrawalCard";
import WithdrawalDetailDrawer from "./WithdrawalDetailDrawer";
import { ErrorState, SkeletonGrid } from "../common/AsyncState";
import { listWithdrawals } from "../../lib/api/admin";
import { toWithdrawalItem } from "../../lib/api/adapters";
import type { WithdrawalStatus } from "../../lib/api/types";
import { useResource } from "../../lib/hooks/useResource";
import { Chips, ListFooter } from "./ListControls";
import styles from "./RequestsActivity.module.css";

const PAGE_SIZE = 6;

const STATUSES: { id: WithdrawalStatus; label: string; empty: string }[] = [
  { id: "PENDING", label: "Pending", empty: "No requests waiting for review." },
  {
    id: "PROCESSING",
    label: "Processing",
    empty: "No transfers in progress.",
  },
  { id: "FAILED", label: "Failed", empty: "No failed transfers." },
  { id: "COMPLETED", label: "Completed", empty: "No completed payouts yet." },
  { id: "REJECTED", label: "Rejected", empty: "No rejected requests." },
];

/** Withdrawal queue: approve/reject pending ones, retry failed ones. */
export const WithdrawalRequests: React.FC = () => {
  const [status, setStatus] = useState<WithdrawalStatus>("PENDING");
  const [page, setPage] = useState(1);
  const [viewId, setViewId] = useState<string | null>(null);

  const withdrawals = useResource(
    async (signal) => {
      const result = await listWithdrawals(
        { page, limit: PAGE_SIZE, status },
        { signal },
      );
      return { items: result.items.map(toWithdrawalItem), meta: result.meta };
    },
    [page, status],
  );

  const items = withdrawals.data?.items ?? [];
  const meta = withdrawals.data?.meta;

  return (
    <>
      <Chips
        options={STATUSES}
        value={status}
        onChange={(next) => {
          setStatus(next);
          setPage(1);
        }}
        label="Withdrawal status"
      />

      {withdrawals.error ? (
        <ErrorState message={withdrawals.error} onRetry={withdrawals.reload} />
      ) : withdrawals.loading && !withdrawals.data ? (
        <SkeletonGrid
          count={PAGE_SIZE}
          className={styles.requestGrid}
          height={200}
        />
      ) : items.length === 0 ? (
        <p className={styles.empty}>
          {STATUSES.find((item) => item.id === status)?.empty}
        </p>
      ) : (
        <div className={styles.requestGrid} aria-busy={withdrawals.loading}>
          {items.map((item) => (
            <WithdrawalCard
              key={item.id}
              item={item}
              onView={() => setViewId(String(item.id))}
            />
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
          label="Withdrawal pages"
        />
      )}

      <WithdrawalDetailDrawer
        withdrawalId={viewId}
        onClose={() => setViewId(null)}
        onChanged={withdrawals.reload}
      />
    </>
  );
};

export default WithdrawalRequests;
