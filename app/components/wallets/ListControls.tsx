"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./RequestsActivity.module.css";

// ---- Pager -----------------------------------------------------------------

export const Pager: React.FC<{
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  label: string;
}> = ({ page, pageCount, onPage, label }) => {
  const start = Math.min(Math.max(1, page - 3), Math.max(1, pageCount - 6));
  return (
    <nav className={styles.pager} aria-label={label}>
      <button
        type="button"
        className={styles.pageStep}
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onPage(Math.max(1, page - 1))}
      >
        <ChevronLeft className={styles.rangeIcon} />
      </button>
      {Array.from({ length: Math.min(pageCount, 7) }, (_, index) => {
        const number = start + index;
        return (
          <button
            key={number}
            type="button"
            className={`${styles.pageNumber} ${number === page ? styles.pageActive : ""}`}
            aria-current={number === page ? "page" : undefined}
            onClick={() => onPage(number)}
          >
            {number}
          </button>
        );
      })}
      <button
        type="button"
        className={styles.pageStep}
        aria-label="Next page"
        disabled={page >= pageCount}
        onClick={() => onPage(Math.min(pageCount, page + 1))}
      >
        <ChevronRight className={styles.rangeIcon} />
      </button>
    </nav>
  );
};

export const ListFooter: React.FC<{
  shown: number;
  total: number;
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  label: string;
}> = ({ shown, total, ...pager }) => (
  <div className={styles.footer}>
    <span className={styles.showingText}>
      Showing {shown} of {total.toLocaleString("en-US")} items
    </span>
    <Pager {...pager} />
  </div>
);

// ---- Range picker ----------------------------------------------------------

export const RANGES = [
  { id: "7", label: "Last 7 days", days: 7 },
  { id: "30", label: "Last 30 days", days: 30 },
  { id: "90", label: "Last 90 days", days: 90 },
] as const;

export type RangeId = (typeof RANGES)[number]["id"];

export const rangeById = (id: RangeId) =>
  RANGES.find((item) => item.id === id) ?? RANGES[1];

export const RangePicker: React.FC<{
  value: RangeId;
  onChange: (id: RangeId) => void;
}> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const range = rangeById(value);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div className={styles.rangeWrap} ref={ref}>
      <button
        type="button"
        className={styles.rangeButton}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <Calendar className={styles.rangeIcon} />
        Time range: {range.label}
        <ChevronDown className={styles.rangeIcon} />
      </button>
      {open && (
        <ul className={styles.rangeMenu}>
          {RANGES.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`${styles.rangeOption} ${item.id === value ? styles.rangeOptionActive : ""}`}
                onClick={() => {
                  onChange(item.id);
                  setOpen(false);
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// ---- Status chips ----------------------------------------------------------

export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className={styles.chips} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={`${styles.chip} ${option.id === value ? styles.chipActive : ""}`}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

// ---- Day grouping ----------------------------------------------------------

export const dayLabel = (iso: string | undefined) => {
  if (!iso) return "Undated";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Undated";
  const today = new Date();
  const startOf = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(today) - startOf(date)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
};

export function groupByDay<T>(
  items: T[],
  dateOf: (item: T) => string | undefined,
) {
  return items.reduce<Array<{ group: string; items: T[] }>>((groups, item) => {
    const group = dayLabel(dateOf(item));
    const current = groups[groups.length - 1];
    if (current?.group === group) current.items.push(item);
    else groups.push({ group, items: [item] });
    return groups;
  }, []);
}
