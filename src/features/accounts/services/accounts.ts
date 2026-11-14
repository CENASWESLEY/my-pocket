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
    { id: "dime-usd", provider: "dime", name: "Dime USD", number: "" },
    { id: "dime-assets", provider: "dime", name: "Dime asset value", number: "" },
  ].map((fallback) =>
    (() => {
      const account =
        state.accounts?.find((account) => account.id === fallback.id) ??
        (fallback as FinancialAccount);
      if (account.id === "dime-usd") return { ...account, purpose: "usd" as const };
      if (account.id === "dime-assets") return { ...account, purpose: "assets" as const };
      return account.id === "dime-main" && account.purpose !== "save"
        ? { ...account, name: "Dime Save", snapshot: undefined, purpose: "save" as const }
        : account;
    })(),
  );
}

/** Resolve SCB directly from the latest reconciled file; never add transactions twice. */
export function getAccountViews(state: FinanceState): AccountView[] {
  const statements = [...(state.statements ?? [])].sort((a, b) =>
    a.periodEnd.localeCompare(b.periodEnd),
  );
  const latest = statements.at(-1);
  return getAccounts(state).map((account) => {
    const save =
      account.id === "dime-main"
        ? [...(state.dimeSave?.statements ?? [])]
            .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
            .at(-1)
        : undefined;
    if (save)
      return {
        account: { ...account, number: save.accountNumber },
        snapshot: adjusted(account, {
          balance: save.closingBalance,
          asOf: save.periodEnd,
          estimated: false,
        }),
        source: "statement" as const,
        statementCount: state.dimeSave!.statements.length,
      };
    if (account.provider === "scb" && latest) {
      return {
        account,
        snapshot: adjusted(account, {
          balance: latest.closingBalance,
          asOf: latest.periodEnd,
          estimated: false,
        }),
        source: "statement",
        statementCount: statements.length,
      };
    }
    return {
      account,
      snapshot: account.snapshot ? adjusted(account, account.snapshot) : null,
      source: account.snapshot ? "manual" : "empty",
      statementCount: 0,
    };
  });
}
function adjusted(account: FinancialAccount, snapshot: AccountSnapshot): AccountSnapshot {
  const entries =
    account.entries?.filter((e) => !e.includedInSnapshot && e.date >= snapshot.asOf) ?? [];
  return entries.length
    ? {
        ...snapshot,
        balance:
          snapshot.balance +
          entries.reduce((s, e) => s + (e.direction === "in" ? e.amount : -e.amount), 0),
        estimated: true,
        asOf: entries
          .map((e) => e.date)
          .sort()
          .at(-1)!,
      }
    : snapshot;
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
    !["scb-main", "dime-main", "dime-usd", "dime-assets"].includes(item.id) ||
    item.provider !== (item.id === "scb-main" ? "scb" : "dime") ||
    typeof item.name !== "string" ||
    !item.name.trim() ||
    item.name.length > 100 ||
    typeof item.number !== "string" ||
    (item.number !== "" && !/^\d[\d -]{3,30}\d$/.test(item.number))
  )
    return false;
  if (
    item.purpose !== undefined &&
    item.purpose !==
      (
        { "dime-main": "save", "dime-usd": "usd", "dime-assets": "assets" } as Record<
          string,
          string
        >
      )[item.id]
  )
    return false;
  if (
    item.entries !== undefined &&
    (!Array.isArray(item.entries) ||
      !item.entries.every(
        (e) =>
          e &&
          typeof e.id === "string" &&
          !!e.id &&
          typeof e.date === "string" &&
          validIsoDate(e.date) &&
          ["in", "out"].includes(e.direction) &&
          Number.isSafeInteger(e.amount) &&
          e.amount > 0 &&
          (e.includedInSnapshot === undefined || typeof e.includedInSnapshot === "boolean") &&
          typeof e.note === "string",
      ) ||
      new Set(item.entries.map((e) => e.id)).size !== item.entries.length)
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
  if (!safeAmount(adjusted(item, snapshot).balance)) return false;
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
