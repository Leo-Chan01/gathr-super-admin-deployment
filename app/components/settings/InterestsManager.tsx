"use client";

import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { ErrorState, InlineSpinner } from "../common/AsyncState";
import {
  createInterest,
  deactivateInterest,
  listInterests,
  slugify,
  updateInterest,
} from "@/app/lib/api/interests";
import { ApiError, errorMessage } from "@/app/lib/api/client";
import { useResource } from "@/app/lib/hooks/useResource";
import type { Interest } from "@/app/lib/api/types";
import styles from "./AdminConfig.module.css";

type Filter = "active" | "inactive" | "all";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "inactive", label: "Inactive" },
  { id: "all", label: "All" },
];

const SLUG_RULE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const friendlyError = (err: unknown) =>
  err instanceof ApiError && err.status === 409
    ? "An interest with this name or slug already exists."
    : errorMessage(err);

/** Create, edit, deactivate and reactivate interests (`/interests`). */
export const InterestsManager: React.FC = () => {
  const interests = useResource(
    (signal) => listInterests(true, { signal }),
    [],
  );
  const [filter, setFilter] = useState<Filter>("active");
  const [query, setQuery] = useState("");
  /** "new", an interest id being edited, or null. */
  const [editing, setEditing] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  // A pending "Deactivate?" confirmation expires after a few seconds.
  useEffect(() => {
    if (!confirmId) return;
    const timer = window.setTimeout(() => setConfirmId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmId]);

  const all = interests.data ?? [];
  const term = query.trim().toLowerCase();
  const visible = all
    .filter((item) =>
      filter === "all" ? true : item.isActive === (filter === "active"),
    )
    .filter(
      (item) =>
        !term ||
        item.name.toLowerCase().includes(term) ||
        item.slug.includes(term),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const counts = {
    active: all.filter((item) => item.isActive).length,
    inactive: all.filter((item) => !item.isActive).length,
    all: all.length,
  };

  const replace = (next: Interest) => {
    // Unexpected response shape: refetch rather than insert a broken row.
    if (!next?.id || !next.name) {
      interests.reload();
      return;
    }
    interests.mutate((current) => {
      const list = current ?? [];
      return list.some((item) => item.id === next.id)
        ? list.map((item) =>
            item.id === next.id ? { ...item, ...next } : item,
          )
        : [...list, next];
    });
  };

  const setActive = async (item: Interest, isActive: boolean) => {
    setRowBusy(item.id);
    setRowError(null);
    setConfirmId(null);
    try {
      if (isActive) replace(await updateInterest(item.id, { isActive: true }));
      else {
        await deactivateInterest(item.id);
        replace({ ...item, isActive: false });
      }
    } catch (err) {
      setRowError(`${item.name}: ${friendlyError(err)}`);
    } finally {
      setRowBusy(null);
    }
  };

  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        Interests are the topics people pick for their profile, posts and
        communities. Deactivating one hides it from new choices; existing
        profiles keep it.
      </p>

      <div className={styles.toolbar}>
        <div className={styles.chips} role="group" aria-label="Interest status">
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`${styles.chip} ${filter === option.id ? styles.chipActive : ""}`}
              aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}
            >
              {option.label}
              {interests.data && (
                <span className={styles.count}>{counts[option.id]}</span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.primary}
          onClick={() => setEditing("new")}
          disabled={editing === "new"}
        >
          <Plus aria-hidden="true" /> New interest
        </button>
      </div>

      <input
        type="search"
        className={styles.input}
        placeholder="Search interests"
        aria-label="Search interests"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {editing === "new" && (
        <InterestForm
          onCancel={() => setEditing(null)}
          onSaved={(saved) => {
            replace(saved);
            setEditing(null);
            setFilter("active");
          }}
        />
      )}

      {rowError && <ErrorState message={rowError} compact />}

      {interests.error ? (
        <ErrorState message={interests.error} onRetry={interests.reload} />
      ) : interests.loading && !interests.data ? (
        <p className={styles.muted}>
          <InlineSpinner /> Loading interests…
        </p>
      ) : visible.length === 0 ? (
        <p className={styles.muted}>
          {term ? "No interests match your search." : "Nothing here yet."}
        </p>
      ) : (
        <ul className={styles.list}>
          {visible.map((item) =>
            editing === item.id ? (
              <li key={item.id}>
                <InterestForm
                  interest={item}
                  onCancel={() => setEditing(null)}
                  onSaved={(saved) => {
                    replace(saved);
                    setEditing(null);
                  }}
                />
              </li>
            ) : (
              <li key={item.id} className={styles.item}>
                <div className={styles.itemText}>
                  <span className={styles.itemName}>
                    {item.name}
                    {!item.isActive && (
                      <span className={styles.pillMuted}>Inactive</span>
                    )}
                  </span>
                  <span className={styles.itemMeta}>
                    /{item.slug}
                    {item.description ? ` · ${item.description}` : ""}
                  </span>
                </div>
                <div className={styles.itemActions}>
                  <button
                    type="button"
                    className={styles.ghost}
                    onClick={() => setEditing(item.id)}
                    disabled={rowBusy === item.id}
                  >
                    Edit
                  </button>
                  {item.isActive ? (
                    <button
                      type="button"
                      className={`${styles.ghost} ${styles.danger}`}
                      onClick={() =>
                        confirmId === item.id
                          ? setActive(item, false)
                          : setConfirmId(item.id)
                      }
                      disabled={rowBusy === item.id}
                    >
                      {rowBusy === item.id && <InlineSpinner />}
                      {confirmId === item.id ? "Confirm" : "Deactivate"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.ghost}
                      onClick={() => setActive(item, true)}
                      disabled={rowBusy === item.id}
                    >
                      {rowBusy === item.id && <InlineSpinner />} Reactivate
                    </button>
                  )}
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
};

const InterestForm: React.FC<{
  interest?: Interest;
  onCancel: () => void;
  onSaved: (saved: Interest) => void;
}> = ({ interest, onCancel, onSaved }) => {
  const [name, setName] = useState(interest?.name ?? "");
  const [slug, setSlug] = useState(interest?.slug ?? "");
  /** Keep the slug following the name until it's edited by hand. */
  const [slugTouched, setSlugTouched] = useState(Boolean(interest));
  const [description, setDescription] = useState(interest?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const slugValid = SLUG_RULE.test(slug);
  const canSave = trimmedName.length > 0 && slugValid && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    const body = {
      name: trimmedName,
      slug,
      description: description.trim() || undefined,
    };
    try {
      onSaved(
        interest
          ? await updateInterest(interest.id, {
              ...body,
              // PATCH needs an explicit empty string to clear it.
              description: description.trim(),
            })
          : await createInterest(body),
      );
    } catch (err) {
      setError(friendlyError(err));
      setSaving(false);
    }
  };

  return (
    <form
      className={styles.formCard}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <h4 className={styles.formTitle}>
        {interest ? `Edit “${interest.name}”` : "New interest"}
      </h4>
      <label className={styles.field}>
        <span className={styles.label}>Name</span>
        <input
          className={styles.input}
          value={name}
          placeholder="e.g. Mental Health"
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            if (!slugTouched) setSlug(slugify(event.target.value));
          }}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Slug</span>
        <input
          className={styles.input}
          value={slug}
          placeholder="mental-health"
          onChange={(event) => {
            setSlugTouched(true);
            setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"));
          }}
          aria-invalid={slug !== "" && !slugValid}
        />
        {slug !== "" && !slugValid && (
          <span className={styles.fieldError}>
            Lowercase letters, numbers and single hyphens only.
          </span>
        )}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Description (optional)</span>
        <textarea
          className={styles.input}
          rows={2}
          value={description}
          placeholder="What this interest covers"
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      {error && <ErrorState message={error} compact />}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.ghost}
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
        <button type="submit" className={styles.primary} disabled={!canSave}>
          {saving && <InlineSpinner />} {interest ? "Save" : "Create interest"}
        </button>
      </div>
    </form>
  );
};

export default InterestsManager;
