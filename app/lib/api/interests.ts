import { apiRequest } from "./client";
import type { Interest, InterestInput } from "./types";

type Opts = { signal?: AbortSignal };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * GET /interests returns `{ interests: [...] }` once the client strips the
 * `{ success, data }` envelope. Also accept a bare array or `{ data: [...] }`.
 */
const asList = (value: unknown): Interest[] => {
  if (Array.isArray(value)) return value as Interest[];
  if (isRecord(value)) {
    for (const key of ["interests", "data", "items"]) {
      const list = value[key];
      if (Array.isArray(list)) return list as Interest[];
    }
  }
  return [];
};

/** Create/update may wrap the record as `{ interest: {...} }`, like the list. */
const asInterest = (value: unknown): Interest =>
  (isRecord(value) && isRecord(value.interest)
    ? value.interest
    : value) as Interest;

/** GET /interests — admins can include deactivated ones. */
export const listInterests = async (includeInactive: boolean, o?: Opts) =>
  asList(
    await apiRequest("/interests", {
      ...o,
      query: includeInactive ? { includeInactive: true } : undefined,
    }),
  );

export const createInterest = async (
  body: Required<Pick<InterestInput, "name" | "slug">> & InterestInput,
) => asInterest(await apiRequest("/interests", { method: "POST", body }));

export const updateInterest = async (id: string, body: InterestInput) =>
  asInterest(
    await apiRequest(`/interests/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
    }),
  );

/** DELETE only deactivates; PATCH `{ isActive: true }` brings it back. */
export const deactivateInterest = (id: string) =>
  apiRequest(`/interests/${encodeURIComponent(id)}`, { method: "DELETE" });

/** Lowercase, hyphen-separated slug, matching CreateInterestDto's rule. */
export const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
