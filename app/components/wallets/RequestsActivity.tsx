"use client";

import React, { useState } from "react";
import TransactionHistory from "./TransactionHistory";
import WithdrawalRequests from "./WithdrawalRequests";
import WalletAccounts from "./WalletAccounts";
import DonationsList from "./DonationsList";
import styles from "./RequestsActivity.module.css";

const TABS = [
  {
    id: "withdrawals",
    label: "Withdrawal requests",
    subtitle: "Approve or reject requests, and follow up on failed transfers",
  },
  {
    id: "history",
    label: "Transaction history",
    subtitle: "Every wallet credit and debit across the platform",
  },
  {
    id: "accounts",
    label: "Wallet accounts",
    subtitle: "Balances for every wallet; freeze one to stop payments",
  },
  {
    id: "donations",
    label: "Donations",
    subtitle: "Donations received across campaigns, events and communities",
  },
] as const;

type ActivityTab = (typeof TABS)[number]["id"];

export const RequestsActivity: React.FC = () => {
  // Withdrawal requests first: it's the queue that needs action.
  const [tab, setTab] = useState<ActivityTab>("withdrawals");
  const current = TABS.find((item) => item.id === tab) ?? TABS[0];

  return (
    <section className={styles.container}>
      <div className={styles.head}>
        <div>
          <h2 className={styles.title}>Requests & Activity</h2>
          <p className={styles.subtitle}>{current.subtitle}</p>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="Activity type">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`${styles.tab} ${tab === item.id ? styles.tabActive : ""}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "withdrawals" && <WithdrawalRequests />}
      {tab === "history" && <TransactionHistory />}
      {tab === "accounts" && <WalletAccounts />}
      {tab === "donations" && <DonationsList />}
    </section>
  );
};

export default RequestsActivity;
