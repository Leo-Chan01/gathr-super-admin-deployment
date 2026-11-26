// Payout approval, admin wallet management, provider actions and donations.
// None of these responses have a schema in swagger.json; see ./walletAdapters.
import { apiRequest } from "./client";
import { toPage } from "./adapters";
import type {
  Commission,
  DisbursalInput,
  PageQuery,
  Raw,
  WalletQuery,
} from "./types";

type Opts = { signal?: AbortSignal };
const id = (value: string) => encodeURIComponent(value);

// ---- Payout approval -------------------------------------------------------
// A withdrawal request from /admin/withdrawals is a payout row, so its `id`
// is the payout ID these endpoints take.

export const approvePayout = (payoutId: string) =>
  apiRequest<Raw>(`/admin/payouts/${id(payoutId)}/approve`, {
    method: "POST",
  });

export const rejectPayout = (payoutId: string, reason: string) =>
  apiRequest<Raw>(`/admin/payouts/${id(payoutId)}/reject`, {
    method: "POST",
    body: { reason },
  });

// ---- Provider actions on a payout -----------------------------------------

/** Re-read the transfer's state from Paystack/Stripe. */
export const syncPayout = (payoutId: string) =>
  apiRequest<Raw>(`/wallet-payments/payouts/${id(payoutId)}/sync`, {
    method: "POST",
  });

/** Send a FAILED payout to the provider again. */
export const retryPayout = (payoutId: string) =>
  apiRequest<Raw>(`/wallet-payments/payouts/${id(payoutId)}/retry`, {
    method: "POST",
  });

/** Complete a transfer the provider is holding for an OTP. */
export const finalizePayoutOtp = (payoutId: string, otp: string) =>
  apiRequest<Raw>(`/wallet-payments/payouts/${id(payoutId)}/finalize-otp`, {
    method: "POST",
    body: { otp },
  });

/** CSV statement for one payout. */
export const getPayoutStatement = (payoutId: string) =>
  apiRequest<unknown>(`/admin/wallet/payouts/${id(payoutId)}/statement`);

// ---- Admin wallet ----------------------------------------------------------

const walletQuery = (query: WalletQuery) => ({ ...query });

export const getWalletOverview = (o?: Opts) =>
  apiRequest<Raw>("/admin/wallet/overview", o);

export const listWalletAccounts = async (query: WalletQuery, o?: Opts) =>
  toPage(
    await apiRequest("/admin/wallet/accounts", {
      ...o,
      query: walletQuery(query),
    }),
    query,
  );

export const freezeWallet = (
  walletId: string,
  isLocked: boolean,
  reason?: string,
) =>
  apiRequest<Raw>(`/admin/wallet/accounts/${id(walletId)}/freeze`, {
    method: "PATCH",
    body: reason ? { isLocked, reason } : { isLocked },
  });

export const getCommission = (o?: Opts) =>
  apiRequest<Raw>("/admin/wallet/commission", o);

export const updateCommission = (body: Commission) =>
  apiRequest<Raw>("/admin/wallet/commission", { method: "PATCH", body });

export const listWalletTransactions = async (query: WalletQuery, o?: Opts) =>
  toPage(
    await apiRequest("/admin/wallet/transactions", {
      ...o,
      query: walletQuery(query),
    }),
    query,
  );

export const listWalletPayouts = async (query: WalletQuery, o?: Opts) =>
  toPage(
    await apiRequest("/admin/wallet/payouts", {
      ...o,
      query: walletQuery(query),
    }),
    query,
  );

/** Platform ledger as CSV (the mobile docs note statements are raw CSV). */
export const getWalletStatement = (query: WalletQuery) =>
  apiRequest<unknown>("/admin/wallet/statement", {
    query: walletQuery(query),
  });

// ---- Banks & disbursals ----------------------------------------------------

export const listBanks = (o?: Opts) =>
  apiRequest<unknown>("/wallet-payments/banks", o);

export const resolveBankAccount = (
  bankCode: string,
  accountNumber: string,
  o?: Opts,
) =>
  apiRequest<Raw>("/wallet-payments/banks/resolve", {
    ...o,
    query: { bankCode, accountNumber },
  });

export const createDisbursal = (body: DisbursalInput) =>
  apiRequest<Raw>("/wallet-payments/disbursals", { method: "POST", body });

// ---- Donations -------------------------------------------------------------

export const listDonations = async (query: PageQuery, o?: Opts) =>
  toPage(
    await apiRequest("/admin/donations", {
      ...o,
      query: { page: query.page ?? 1, limit: query.limit ?? 10 },
    }),
    query,
  );
