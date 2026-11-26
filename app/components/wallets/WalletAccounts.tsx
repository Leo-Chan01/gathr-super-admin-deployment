"use client";

import React, { useEffect, useState } from "react";
import UserAvatar from "../common/UserAvatar";
import avatarStyles from "../dashboard/AvatarIllustration.module.css";
import { ErrorState, SkeletonGrid } from "../common/AsyncState";
import { freezeWallet, listWalletAccounts } from "../../lib/api/wallet";
import {
  toWalletAccount,
  type WalletAccount,
} from "../../lib/api/walletAdapters";
import { formatMoney } from "../../lib/api/adapters";
import { useResource } from "../../lib/hooks/useResource";
import { Chips, ListFooter } from "./ListControls";
import FreezeWalletDialog from "./FreezeWalletDialog";
import styles from "./RequestsActivity.module.css";

const PAGE_SIZE = 10;

type StateFilter = "all" | "active" | "frozen";
const STATES: { id: StateFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "frozen", label: "Frozen" },
];

/** Every wallet on the platform, with freeze/unfreeze. */
export const WalletAccounts: React.FC = () => {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [state, setState] = useState<StateFilter>("all");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<WalletAccount | null>(null);

  // Debounce typing into the server-side search.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [query]);

  const accounts = useResource(
    async (signal) => {
      const result = await listWalletAccounts(
        { page, limit: PAGE_SIZE, search: search || undefined },
        { signal },
      );
      return { items: result.items.map(toWalletAccount), meta: result.meta };
    },
    [page, search],
  );

  // The spec's `state` filter has no documented values, so Active/Frozen
  // filters the loaded page by `isLocked`. Switch to `state` once confirmed.
  const items = (accounts.data?.items ?? []).filter((wallet) =>
    state === "all" ? true : wallet.isLocked === (state === "frozen"),
  );
  const meta = accounts.data?.meta;

  const confirmFreeze = async (isLocked: boolean, reason?: string) => {
    if (!target) return;
    await freezeWallet(target.id, isLocked, reason);
    const id = target.id;
    accounts.mutate(
      (current) =>
        current && {
          ...current,
          items: current.items.map((wallet) =>
            wallet.id === id
              ? { ...wallet, isLocked, lockedReason: reason }
              : wallet,
          ),
        },
    );
  };

  return (
    <>
      <div className={styles.toolbar}>
        <Chips
          options={STATES}
          value={state}
          onChange={(next) => {
            setState(next);
            setPage(1);
          }}
          label="Wallet state"
        />
        <input
          type="search"
          className={styles.searchField}
          placeholder="Search by owner, campaign or community"
          aria-label="Search wallets"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {accounts.error ? (
        <ErrorState message={accounts.error} onRetry={accounts.reload} />
      ) : accounts.loading && !accounts.data ? (
        <SkeletonGrid count={1} height={320} />
      ) : items.length === 0 ? (
        <p className={styles.empty}>No wallets match.</p>
      ) : (
        <div className={styles.dayCard} aria-busy={accounts.loading}>
          {items.map((wallet) => (
            <div key={wallet.id} className={styles.row}>
              <span className={styles.rowLeft}>
                <UserAvatar
                  src={wallet.avatarUrl}
                  className={avatarStyles.round}
                  imageClassName={styles.rowAvatar}
                />
                <span className={styles.rowMain}>
                  <span className={styles.rowName}>{wallet.ownerName}</span>
                  <span className={styles.rowMeta}>
                    {wallet.kind} wallet
                    {wallet.isLocked && wallet.lockedReason
                      ? ` · Frozen: ${wallet.lockedReason}`
                      : ""}
                  </span>
                </span>
              </span>
              <span className={styles.rowRight}>
                <span className={styles.amountBlock}>
                  <span className={`${styles.amount} ${styles.neutral}`}>
                    {formatMoney(wallet.balance, wallet.currency)}
                  </span>
                  {!!wallet.pendingBalance && (
                    <span className={styles.rowMeta}>
                      {formatMoney(wallet.pendingBalance, wallet.currency)}{" "}
                      pending
                    </span>
                  )}
                </span>
                <span
                  className={`${styles.pill} ${wallet.isLocked ? styles.pillBad : styles.pillOk}`}
                >
                  {wallet.isLocked ? "Frozen" : "Active"}
                </span>
                <button
                  type="button"
                  className={`${styles.rowAction} ${wallet.isLocked ? styles.rowActionUnlock : ""}`}
                  onClick={() => setTarget(wallet)}
                >
                  {wallet.isLocked ? "Unfreeze" : "Freeze"}
                </button>
              </span>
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
          label="Wallet pages"
        />
      )}

      <FreezeWalletDialog
        wallet={target}
        onClose={() => setTarget(null)}
        onConfirm={confirmFreeze}
      />
    </>
  );
};

export default WalletAccounts;
