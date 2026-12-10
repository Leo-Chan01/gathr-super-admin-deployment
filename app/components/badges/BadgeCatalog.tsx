"use client";

import React, { useState } from "react";
import { Award, ImageOff, Pencil, Plus, Power, PowerOff } from "lucide-react";
import { ErrorState, InlineSpinner, SkeletonGrid } from "../common/AsyncState";
import UserAvatar from "../common/UserAvatar";
import { Chips, ListFooter } from "../wallets/ListControls";
import list from "../wallets/RequestsActivity.module.css";
import { errorMessage } from "../../lib/api/client";
import { formatMoney } from "../../lib/api/adapters";
import {
  createBadge,
  deactivateBadge,
  listBadges,
  updateBadge,
  type Badge,
  type BadgeInput,
} from "../../lib/api/badges";
import { useResource } from "../../lib/hooks/useResource";
import BadgeFormDialog from "./BadgeFormDialog";
import DeactivateBadgeDialog from "./DeactivateBadgeDialog";
import styles from "./Badges.module.css";

const PAGE_SIZE = 24;

type StatusFilter = "all" | "active" | "inactive";
const STATUSES: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "inactive", label: "Inactive" },
];

/** The badge catalog people buy from to tip posts, with create/edit/deactivate. */
export const BadgeCatalog: React.FC = () => {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [editing, setEditing] = useState<Badge | "new" | null>(null);
  const [deactivating, setDeactivating] = useState<Badge | null>(null);
  const [reactivatingId, setReactivatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const badges = useResource(
    (signal) => listBadges({ page, limit: PAGE_SIZE }, { signal }),
    [page],
  );

  // GET /admin/badges takes no status filter, so this filters the loaded page.
  const items = (badges.data?.items ?? []).filter((badge) =>
    status === "all" ? true : badge.isActive === (status === "active"),
  );
  const meta = badges.data?.meta;

  const patchLocal = (badgeId: string, patch: Partial<Badge>) =>
    badges.mutate(
      (current) =>
        current && {
          ...current,
          items: current.items.map((badge) =>
            badge.id === badgeId ? { ...badge, ...patch } : badge,
          ),
        },
    );

  const save = async (input: Partial<BadgeInput>) => {
    setActionError(null);
    if (editing === "new") {
      await createBadge(input as BadgeInput);
      // Where a new badge lands depends on the server's sort order.
      badges.reload();
    } else if (editing) {
      const updated = await updateBadge(editing.id, input);
      patchLocal(editing.id, updated ?? input);
    }
  };

  const deactivate = async () => {
    if (!deactivating) return;
    await deactivateBadge(deactivating.id);
    patchLocal(deactivating.id, { isActive: false });
  };

  const reactivate = async (badge: Badge) => {
    setReactivatingId(badge.id);
    setActionError(null);
    try {
      await updateBadge(badge.id, { isActive: true });
      patchLocal(badge.id, { isActive: true });
    } catch (err) {
      setActionError(`Couldn't reactivate ${badge.name}: ${errorMessage(err)}`);
    } finally {
      setReactivatingId(null);
    }
  };

  return (
    <>
      <div className={styles.toolbar}>
        <Chips
          options={STATUSES}
          value={status}
          onChange={setStatus}
          label="Badge status"
        />
        <button
          type="button"
          className={styles.newButton}
          onClick={() => setEditing("new")}
        >
          <Plus aria-hidden="true" />
          New badge
        </button>
      </div>

      {actionError && <ErrorState message={actionError} compact />}

      {badges.error ? (
        <ErrorState message={badges.error} onRetry={badges.reload} />
      ) : badges.loading && !badges.data ? (
        <SkeletonGrid count={8} height={260} className={styles.grid} />
      ) : items.length === 0 ? (
        <div className={styles.empty}>
          <Award aria-hidden="true" />
          {status === "all" ? (
            <>
              <strong>No badges yet</strong>
              Create the first badge people can gift to posts.
            </>
          ) : (
            <>No {status} badges on this page.</>
          )}
        </div>
      ) : (
        <div className={styles.grid} aria-busy={badges.loading}>
          {items.map((badge) => (
            <article
              key={badge.id}
              className={`${styles.card} ${badge.isActive ? "" : styles.cardInactive}`}
            >
              <div className={styles.artFrame}>
                <UserAvatar
                  src={badge.imageUrl}
                  alt={badge.name}
                  imageClassName={styles.art}
                  fallback={
                    <ImageOff
                      className={styles.artMissing}
                      aria-label="No artwork"
                    />
                  }
                />
              </div>
              <div className={styles.cardBody}>
                <div className={styles.cardHead}>
                  <h3 className={styles.name} title={badge.name}>
                    {badge.name}
                  </h3>
                  <span
                    className={`${list.pill} ${badge.isActive ? list.pillOk : list.pillMuted}`}
                  >
                    {badge.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <span className={styles.worth}>
                  {formatMoney(badge.worth, "NGN")}{" "}
                  <span className={styles.worthUnit}>per badge</span>
                </span>
              </div>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => setEditing(badge)}
                >
                  <Pencil aria-hidden="true" />
                  Edit
                </button>
                {badge.isActive ? (
                  <button
                    type="button"
                    className={`${styles.action} ${styles.actionDanger}`}
                    onClick={() => setDeactivating(badge)}
                  >
                    <PowerOff aria-hidden="true" />
                    Deactivate
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`${styles.action} ${styles.actionGood}`}
                    onClick={() => reactivate(badge)}
                    disabled={reactivatingId === badge.id}
                  >
                    {reactivatingId === badge.id ? (
                      <InlineSpinner />
                    ) : (
                      <Power aria-hidden="true" />
                    )}
                    Reactivate
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <ListFooter
          shown={items.length}
          total={meta.totalItems}
          page={page}
          pageCount={meta.totalPages}
          onPage={setPage}
          label="Badge pages"
        />
      )}

      <BadgeFormDialog
        target={editing}
        onClose={() => setEditing(null)}
        onSubmit={save}
      />
      <DeactivateBadgeDialog
        badge={deactivating}
        onClose={() => setDeactivating(null)}
        onConfirm={deactivate}
      />
    </>
  );
};

export default BadgeCatalog;
