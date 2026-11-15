import { DEFAULT_CATEGORIES, getCategory } from "../config";
import type { Category, Transaction } from "../types";
import { cashDelta } from "./calculations";

/** A purpose correction cannot turn a bank debit into income or a credit into spending. */
export function canCategorizeTogether(
  records: Transaction[],
  categoryId: string,
  categories: readonly Category[] = DEFAULT_CATEGORIES,
): boolean {
  const category = categories.find((c) => c.id === categoryId);
  return (
    records.length > 0 &&
    !!category &&
    records.every(
      (t) =>
        t.kind !== "transfer" &&
        (category?.kind !== "income" || cashDelta(t) > 0) &&
        (!["expense", "investment"].includes(category?.kind ?? "") || cashDelta(t) < 0),
    )
  );
}

/** Apply one manual correction atomically; source money, evidence and unselected records survive. */
export function categorizeTransactions(
  transactions: Transaction[],
  ids: string[],
  categoryId: string,
  updatedAt = new Date().toISOString(),
  categories: readonly Category[] = DEFAULT_CATEGORIES,
): Transaction[] {
  const selected = new Set(ids);
  const records = transactions.filter((t) => selected.has(t.id));
  if (
    selected.size !== ids.length ||
    records.length !== selected.size ||
    !canCategorizeTogether(records, categoryId, categories)
  )
    throw new Error("Invalid bulk category selection");
  const kind = getCategory(categoryId, categories).kind;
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
