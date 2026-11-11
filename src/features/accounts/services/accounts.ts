import { uiLocale } from "@/lib/i18n";
import type { AccountSnapshot, FinancialAccount, FinanceState } from "@/features/finance/types";
import { validIsoDate } from "@/features/finance/services/csv";

export interface AccountView {
  account: FinancialAccount;
  snapshot: AccountSnapshot | null;
  source: "statement" | "manual" | "empty";
  statementCount: number;
}

/** Supply editable account shells for older backups without inventing balances. */
export function getAccounts(state: FinanceState): FinancialAccount[] {
  return [
    { id: "scb-main", provider: "scb", name: "SCB", number: "" },
    { id: "dime-main", provider: "dime", name: "Dime", number: "" },
  ].map(
    (fallback) =>
      state.accounts?.find((account) => account.id === fallback.id) ??
      (fallback as FinancialAccount),
  );
}

/** Resolve SCB directly from the latest reconciled file; never add transactions twice. */
export function getAccountViews(state: FinanceState): AccountView[] {
  const statements = [...(state.statements ?? [])].sort((a, b) =>
    a.periodEnd.localeCompare(b.periodEnd),
  );
  const latest = statements.at(-1);
  return getAccounts(state).map((account) => {
    if (account.provider === "scb" && latest) {
      return {
        account,
        snapshot: { balance: latest.closingBalance, asOf: latest.periodEnd, estimated: false },
        source: "statement",
        statementCount: statements.length,
      };
    }
    return {
      account,
      snapshot: account.snapshot ?? null,
      source: account.snapshot ? "manual" : "empty",
      statementCount: 0,
    };
  });
}

/** Hide the middle digits, including when the global privacy switch is enabled. */
export function maskAccountNumber(value: string, hidden = false): string {
  if (!value.trim()) return "ยังไม่ได้ระบุเลขบัญชี";
  if (hidden) return "•••-••••••-•";
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10)
    return `${digits.slice(0, 3)}-••••${digits.slice(7, 9)}-${digits.at(-1)}`;
  return `•••• ${digits.slice(-4)}`;
}

/** Validate private metadata and optional breakdown before persistence or JSON restore. */
export function isFinancialAccount(value: unknown): value is FinancialAccount {
  if (!value || typeof value !== "object") return false;
  const item = value as FinancialAccount;
  if (
    !["scb-main", "dime-main"].includes(item.id) ||
    item.provider !== (item.id === "scb-main" ? "scb" : "dime") ||
    typeof item.name !== "string" ||
    !item.name.trim() ||
    item.name.length > 100 ||
    typeof item.number !== "string" ||
    (item.number !== "" && !/^\d[\d -]{3,30}\d$/.test(item.number))
  )
    return false;
  if (item.snapshot === undefined) return true;
  const snapshot = item.snapshot;
  if (!snapshot || typeof snapshot !== "object") return false;
  /** Keep every amount finite, nonnegative, and exact to one satang. */
  function safeAmount(amount: unknown): amount is number {
    return typeof amount === "number" && Number.isSafeInteger(amount) && amount >= 0;
  }
  if (
    !safeAmount(snapshot.balance) ||
    typeof snapshot.estimated !== "boolean" ||
    typeof snapshot.asOf !== "string" ||
    !validIsoDate(snapshot.asOf)
  )
    return false;
  const hasBreakdown = snapshot.cash !== undefined || snapshot.assets !== undefined;
  return (
    !hasBreakdown ||
    (item.provider === "dime" &&
      safeAmount(snapshot.cash) &&
      safeAmount(snapshot.assets) &&
      snapshot.cash + snapshot.assets === snapshot.balance)
  );
}

/** Format a valuation date in the Thai calendar without shifting its calendar day. */
export function accountDate(iso: string): string {
  return new Intl.DateTimeFormat(uiLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${iso}T12:00:00+07:00`));
}

/** Use the user's financial timezone when initializing a new manual valuation. */
export function todayInBangkok(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Bangkok",
  }).formatToParts(new Date());
  return ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)!.value)
    .join("-");
}
