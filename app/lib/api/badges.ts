// Admin badge catalog: the badges people buy to tip a post's author.
// Endpoints are under "Admin Badges" in swagger.json. None of the responses
// have a schema there, so badges are read through `toBadge` with a few likely
// field names (the mobile app parses the same payloads the same way).
import { apiRequest } from "./client";
import { image, isObject, num, pick, str, toPage } from "./adapters";
import type { PageQuery, Raw } from "./types";

type Opts = { signal?: AbortSignal };
const id = (value: string) => encodeURIComponent(value);

export interface Badge {
  id: string;
  name: string;
  imageUrl: string;
  /** Price per badge, in Naira. */
  worth: number;
  isActive: boolean;
  createdAt?: string;
}

/** CreateBadgeDto. `worth` is in Naira, minimum 0.01. */
export interface BadgeInput {
  name: string;
  imageUrl: string;
  worth: number;
  isActive?: boolean;
}

/** UpdateBadgeDto: every field optional. */
export type BadgeUpdate = Partial<BadgeInput>;

/** Lowest price the backend accepts (CreateBadgeDto.worth.minimum). */
export const MIN_BADGE_WORTH = 0.01;

export const toBadge = (raw: Raw): Badge => ({
  id: str(raw, "id", "_id", "badgeId") ?? "",
  name: str(raw, "name", "title") ?? "Untitled badge",
  imageUrl: image(raw, "imageUrl", "image", "iconUrl") ?? "",
  worth: num(raw, "worth", "price", "amount") ?? 0,
  // Only an explicit `false` marks a badge inactive.
  isActive: pick(raw, "isActive") !== false,
  createdAt: str(raw, "createdAt"),
});

/** A create/update response may be the badge itself or wrap it. */
const badgeFrom = (body: unknown): Badge | null => {
  const node = isObject(body) && isObject(body.badge) ? body.badge : body;
  return isObject(node) && str(node, "id", "_id") ? toBadge(node) : null;
};

export const listBadges = async (query: PageQuery, o?: Opts) => {
  const result = toPage(
    await apiRequest("/admin/badges", {
      ...o,
      query: { page: query.page ?? 1, limit: query.limit ?? 10 },
    }),
    query,
  );
  return { items: result.items.map(toBadge), meta: result.meta };
};

export const createBadge = async (body: BadgeInput) =>
  badgeFrom(await apiRequest("/admin/badges", { method: "POST", body }));

export const updateBadge = async (badgeId: string, body: BadgeUpdate) =>
  badgeFrom(
    await apiRequest(`/admin/badges/${id(badgeId)}`, {
      method: "PATCH",
      body,
    }),
  );

/** Deactivates the badge; gift history is kept. Reactivate with `updateBadge`. */
export const deactivateBadge = (badgeId: string) =>
  apiRequest<Raw>(`/admin/badges/${id(badgeId)}`, { method: "DELETE" });

/**
 * Uploads badge artwork and returns its URL, to pass as `imageUrl` when
 * creating or editing a badge.
 */
export const uploadBadgeImage = async (file: File) => {
  const form = new FormData();
  form.append("file", file);
  const body = await apiRequest<unknown>("/admin/badges/image", {
    method: "POST",
    body: form,
  });
  const url =
    typeof body === "string"
      ? body
      : (str(body, "url", "imageUrl", "secureUrl", "location", "fileUrl") ??
        image(body, "file", "image", "data"));
  if (!url) throw new Error("The upload succeeded but returned no image URL.");
  if (!isWebUrl(url))
    throw new Error(
      `The upload returned "${url}", which isn't a full http(s) link, so the badge can't use it.`,
    );
  return url;
};

/** An absolute http:// or https:// URL: what CreateBadgeDto.imageUrl needs. */
const isWebUrl = (value: string) => {
  try {
    const { protocol, hostname } = new URL(value);
    return (protocol === "http:" || protocol === "https:") && hostname !== "";
  } catch {
    return false;
  }
};
