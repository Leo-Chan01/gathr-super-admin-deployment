"use client";

import React from "react";
import Image from "next/image";
import { ErrorState } from "../common/AsyncState";
import { getWalletOverview } from "../../lib/api/wallet";
import { toWalletOverview } from "../../lib/api/walletAdapters";
import { formatMoney } from "../../lib/api/adapters";
import { useResource } from "../../lib/hooks/useResource";
import styles from "./WalletSummaryCards.module.css";

/** Platform totals from GET /admin/wallet/overview. */
export const WalletSummaryCards: React.FC = () => {
  const overview = useResource(
    (signal) => getWalletOverview({ signal }).then(toWalletOverview),
    [],
  );
  const data = overview.data;
  const money = (value: number | undefined) =>
    data ? formatMoney(value, data.currency) : "";

  if (overview.error)
    return <ErrorState message={overview.error} onRetry={overview.reload} />;

  return (
    <div className={styles.grid} aria-busy={overview.loading}>
      <article className={`${styles.card} ${styles.balanceCard}`}>
        <p className={styles.badge}>Available balance</p>
        <p className={styles.value}>
          {data ? money(data.availableBalance) : <Placeholder />}
        </p>
        {data?.commissionEarned !== undefined && (
          <p className={styles.sub}>
            {money(data.commissionEarned)} earned in fees
          </p>
        )}
        <Image
          src="/images/safe-box.png"
          alt=""
          width={152}
          height={152}
          className={styles.balanceArt}
        />
      </article>

      <article className={`${styles.card} ${styles.payoutsCard}`}>
        <p className={styles.badge}>Total payouts sent</p>
        <p className={styles.value}>
          {data ? money(data.totalPayouts) : <Placeholder />}
        </p>
        {data?.pendingPayouts !== undefined && (
          <p className={styles.sub}>
            {data.pendingPayouts.toLocaleString("en-US")} waiting for review
          </p>
        )}
        <Image
          src="/images/arrow-box.png"
          alt=""
          width={134}
          height={134}
          className={styles.payoutArt}
        />
      </article>
    </div>
  );
};

const Placeholder = () => (
  <span className={styles.placeholder} aria-label="Loading" />
);

export default WalletSummaryCards;
