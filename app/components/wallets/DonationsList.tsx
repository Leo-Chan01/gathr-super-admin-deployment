"use client";

import React, { useState } from "react";
import UserAvatar from "../common/UserAvatar";
import avatarStyles from "../dashboard/AvatarIllustration.module.css";
import { ErrorState, SkeletonGrid } from "../common/AsyncState";
import { listDonations } from "../../lib/api/wallet";
import { toDonationRow } from "../../lib/api/walletAdapters";
import { formatMoney } from "../../lib/api/adapters";
import { useResource } from "../../lib/hooks/useResource";
import { ListFooter, groupByDay } from "./ListControls";
import styles from "./RequestsActivity.module.css";

const PAGE_SIZE = 12;

/** Every donation on the platform, from GET /admin/donations. */
export const DonationsList: React.FC = () => {
  const [page, setPage] = useState(1);
  const donations = useResource(
    async (signal) => {
      const result = await listDonations(
        { page, limit: PAGE_SIZE },
        { signal },
      );
      return { items: result.items.map(toDonationRow), meta: result.meta };
    },
    [page],
  );

  const items = donations.data?.items ?? [];
  const meta = donations.data?.meta;
  const groups = groupByDay(items, (row) => row.createdAt);

  return (
    <>
      {donations.error ? (
        <ErrorState message={donations.error} onRetry={donations.reload} />
      ) : donations.loading && !donations.data ? (
        <SkeletonGrid count={3} height={150} className={styles.groups} />
      ) : groups.length === 0 ? (
        <p className={styles.empty}>No donations yet.</p>
      ) : (
        <div className={styles.groups} aria-busy={donations.loading}>
          {groups.map(({ group, items: rows }) => (
            <div key={group}>
              <p className={styles.groupLabel}>{group}</p>
              <div className={styles.dayCard}>
                {rows.map((row) => (
                  <div key={row.id} className={styles.row}>
                    <span className={styles.rowLeft}>
                      <UserAvatar className={avatarStyles.round} />
                      <span className={styles.rowMain}>
                        <span className={styles.rowName}>{row.donor}</span>
                        <span className={styles.rowMeta}>
                          {[row.target, row.provider]
                            .filter(Boolean)
                            .join(" · ") || "Donation"}
                        </span>
                      </span>
                    </span>
                    <span className={styles.rowRight}>
                      <span
                        className={`${styles.pill} ${
                          row.outcome === "success"
                            ? styles.pillOk
                            : row.outcome === "failed"
                              ? styles.pillBad
                              : styles.pillWarn
                        }`}
                      >
                        {row.status || "Pending"}
                      </span>
                      <span
                        className={`${styles.amount} ${row.outcome === "failed" ? styles.failed : styles.credit}`}
                      >
                        {formatMoney(row.amount, row.currency)}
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
          label="Donation pages"
        />
      )}
    </>
  );
};

export default DonationsList;
