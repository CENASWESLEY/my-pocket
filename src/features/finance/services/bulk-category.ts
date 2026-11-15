import { CATEGORIES } from "../config";
import type { Transaction, TransactionKind } from "../types";
import { cashDelta } from "./calculations";

const income = new Set(["salary", "other-income", "family"]);
const expenses = new Set([
  "housing",
  "food",
  "transport",
  "shopping",
  "bills",
  "health",
  "leisure",
  "gaming",
]);

/** A purpose correction cannot turn a bank debit into income or a credit into spending. */
export function canCategorizeTogether(records: Transaction[], categoryId: string): boolean {
  return (
    records.length > 0 &&
    CATEGORIES.some((c) => c.id === categoryId) &&
    records.every(
      (t) =>
        t.kind !== "transfer" &&
        (!income.has(categoryId) || cashDelta(t) > 0) &&
        (!expenses.has(categoryId) || cashDelta(t) < 0),
    )
  );
}

/** Apply one manual correction atomically; source money, evidence and unselected records survive. */
export function categorizeTransactions(
  transactions: Transaction[],
  ids: string[],
  categoryId: string,
  updatedAt = new Date().toISOString(),
): Transaction[] {
  const selected = new Set(ids);
  const records = transactions.filter((t) => selected.has(t.id));
  if (
    selected.size !== ids.length ||
    records.length !== selected.size ||
    !canCategorizeTogether(records, categoryId)
  )
    throw new Error("Invalid bulk category selection");
  const kind: TransactionKind = income.has(categoryId)
    ? "income"
    : expenses.has(categoryId)
      ? "expense"
      : categoryId === "investment"
        ? "investment"
        : categoryId === "transfer" || categoryId === "savings"
          ? "transfer"
          : "unclassified";
  return transactions.map((t) =>
    selected.has(t.id)
      ? {
          ...t,
          categoryId,
          kind,
          direction: t.direction ?? (cashDelta(t) > 0 ? "in" : "out"),
          reviewed: true,
          updatedAt,
          classificationReason: "จัดหมวดหมู่ด้วยตนเองแบบหลายรายการ",
          original: t.original ?? { date: t.date, description: t.description, amount: t.amount },
        }
      : t,
  );
}
