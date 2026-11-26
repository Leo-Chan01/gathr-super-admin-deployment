// Adapters for the admin wallet endpoints. Their responses have no schema in
// swagger.json, so these read the documented ledger/wallet DTOs
// (WalletResponseDto, TransactionResponseDto, DonationResponseDto) and fall
// back to a few likely names. Tighten them once real responses are confirmed.
import {
  avatarOf,
  humanize,
  isObject,
  num,
  pick,
  str,
  toPage,
  userName,
} from "./adapters";
import type { Commission, FeeBearer, Raw } from "./types";

// ---- Overview --------------------------------------------------------------

export interface WalletOverview {
  currency: string;
  availableBalance?: number;
  totalPayouts?: number;
  pendingPayouts?: number;
  commissionEarned?: number;
}

export const toWalletOverview = (raw: Raw): WalletOverview => {
  const root = isObject(raw.overview) ? raw.overview : raw;
  return {
    currency: str(root, "currency") ?? "NGN",
    availableBalance: num(
      root,
      "availableBalance",
      "totalBalance",
      "balance",
      "platformBalance",
      "totals.balance",
      "wallets.totalBalance",
    ),
    totalPayouts: num(
      root,
      "totalPayoutsSent",
      "totalPayouts",
      "totalPayoutAmount",
      "payouts.totalAmount",
      "payouts.completedAmount",
      "totals.payouts",
    ),
    pendingPayouts: num(
      root,
      "pendingPayouts",
      "pendingPayoutsCount",
      "payouts.pending",
      "payouts.pendingCount",
    ),
    commissionEarned: num(
      root,
      "commissionEarned",
      "totalCommission",
      "totalFees",
      "fees.total",
      "commission.total",
    ),
  };
};

// ---- Wallet accounts -------------------------------------------------------

export type WalletKind = "Personal" | "Campaign" | "Community" | "Wallet";

export interface WalletAccount {
  id: string;
  ownerName: string;
  avatarUrl?: string;
  kind: WalletKind;
  balance?: number;
  pendingBalance?: number;
  currency: string;
  isLocked: boolean;
  lockedReason?: string;
  communityId?: string;
}

const walletKind = (raw: Raw): WalletKind => {
  const declared = str(raw, "kind", "type", "walletType")?.toUpperCase() ?? "";
  if (declared.includes("COMMUNITY") || pick(raw, "communityId", "community"))
    return "Community";
  if (
    declared.includes("CAMPAIGN") ||
    declared.includes("GATHR") ||
    pick(raw, "gathrId", "gathr", "campaign")
  )
    return "Campaign";
  if (declared.includes("PERSONAL") || declared.includes("USER"))
    return "Personal";
  return pick(raw, "userId", "user") ? "Personal" : "Wallet";
};

export const toWalletAccount = (raw: Raw): WalletAccount => {
  const user = pick(raw, "user", "owner");
  const community = pick(raw, "community");
  const gathr = pick(raw, "gathr", "campaign");
  return {
    id: str(raw, "id") ?? "",
    ownerName:
      str(gathr, "title", "name") ??
      str(community, "name") ??
      (user ? userName(user) : undefined) ??
      "Unnamed wallet",
    avatarUrl: user ? avatarOf(user) : str(community, "avatar", "logo"),
    kind: walletKind(raw),
    balance: num(raw, "balance", "availableBalance"),
    pendingBalance: num(raw, "pendingBalance"),
    currency: str(raw, "currency") ?? "NGN",
    isLocked: raw.isLocked === true || raw.locked === true,
    lockedReason: str(raw, "lockedReason", "lockReason"),
    communityId: str(raw, "communityId", "community.id"),
  };
};

// ---- Ledger (transactions) -------------------------------------------------

export type Outcome = "success" | "failed" | "pending";

export interface LedgerRow {
  id: string;
  title: string;
  owner?: string;
  /** Absolute amount; `credit` gives the direction. */
  amount: number;
  credit: boolean;
  currency: string;
  outcome: Outcome;
  createdAt?: string;
}

const DEBIT_TYPES = ["DEBIT", "PAYOUT", "WITHDRAW", "FEE", "TRANSFER_OUT"];

export const outcomeOf = (status: string | undefined): Outcome => {
  const value = (status ?? "").toUpperCase();
  if (/FAIL|REJECT|CANCEL|REVERS|DECLIN/.test(value)) return "failed";
  if (/SUCCESS|COMPLETE|SETTLED|PAID/.test(value)) return "success";
  return "pending";
};

/** Same direction rules as the mobile app's WalletTransactionDisplay. */
export const toLedgerRow = (raw: Raw): LedgerRow => {
  const amount = num(raw, "amount") ?? 0;
  const type = str(raw, "type")?.toUpperCase() ?? "";
  const description = str(raw, "description");
  const debit =
    amount < 0 ||
    DEBIT_TYPES.some((word) => type.includes(word)) ||
    /from wallet/i.test(description ?? "");
  const wallet = pick(raw, "wallet");
  const owner = wallet ? toWalletAccount(wallet as Raw).ownerName : undefined;
  return {
    id: str(raw, "id") ?? "",
    title: description || humanize(type) || "Transaction",
    owner: owner === "Unnamed wallet" ? undefined : owner,
    amount: Math.abs(amount),
    credit: !debit,
    currency: str(raw, "currency", "wallet.currency") ?? "NGN",
    outcome: outcomeOf(str(raw, "status")),
    createdAt: str(raw, "createdAt"),
  };
};

// ---- Donations -------------------------------------------------------------

export interface DonationRow {
  id: string;
  donor: string;
  target?: string;
  amount: number;
  currency: string;
  status: string;
  outcome: Outcome;
  provider?: string;
  createdAt?: string;
}

export const toDonationRow = (raw: Raw): DonationRow => {
  const user = pick(raw, "user", "donor");
  const anonymous = raw.anonymous === true;
  return {
    id: str(raw, "id") ?? "",
    donor: anonymous
      ? "Anonymous"
      : (str(raw, "donorName") ?? (user ? userName(user) : "Guest donor")),
    target: str(
      raw,
      "gathr.title",
      "event.title",
      "event.name",
      "community.name",
    ),
    amount: num(raw, "amount") ?? 0,
    currency: str(raw, "currency") ?? "NGN",
    status: humanize(str(raw, "status")),
    outcome: outcomeOf(str(raw, "status")),
    provider: humanize(str(raw, "paymentProvider")) || undefined,
    createdAt: str(raw, "createdAt"),
  };
};

// ---- Banks -----------------------------------------------------------------

export interface Bank {
  name: string;
  code: string;
}

export const toBanks = (body: unknown): Bank[] => {
  const seen = new Set<string>();
  return toPage(body, { limit: 1000 })
    .items.map((raw) => ({
      name: str(raw, "name", "bankName") ?? "",
      code: str(raw, "code", "bankCode") ?? "",
    }))
    .filter((bank) => {
      if (!bank.name || !bank.code || seen.has(bank.code)) return false;
      seen.add(bank.code);
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
};

export const resolvedAccountName = (raw: Raw) =>
  str(
    raw,
    "accountName",
    "account_name",
    "bankAccountName",
    "data.account_name",
    "data.accountName",
  );

// ---- Commission ------------------------------------------------------------

export const toCommission = (raw: Raw): Commission | null => {
  const root = isObject(raw.commission) ? raw.commission : raw;
  const percentage = num(root, "percentage", "rate", "commissionPercentage");
  const bearer = str(root, "feeBearer")?.toUpperCase();
  if (percentage === undefined) return null;
  return {
    percentage,
    feeBearer: (bearer === "PLATFORM" ? "PLATFORM" : "RECIPIENT") as FeeBearer,
  };
};

// ---- Provider responses ----------------------------------------------------

/** Paystack holds a transfer for an OTP when OTP confirmation is on. */
export const needsOtp = (raw: unknown) => {
  if (!isObject(raw)) return false;
  if (raw.requiresOtp === true || raw.otpRequired === true) return true;
  const status = str(
    raw,
    "transferStatus",
    "providerStatus",
    "paymentMetadata.transferStatus",
    "data.status",
    "status",
  );
  return /otp/i.test(status ?? "");
};
