import type { Transaction } from "../types";

/** Physical movement remains independent of a transaction's editable purpose. */
export function cashDelta(item: Transaction): number {
  if (item.bank || item.direction)
    return (item.direction === "in" || (item.bank?.credit ?? 0) > 0 ? 1 : -1) * item.amount;
  if (item.kind === "transfer") return 0;
  return item.kind === "income" ? item.amount : -item.amount;
}
export function externalCashDelta(item: Transaction): number {
  return item.kind === "transfer" ? 0 : cashDelta(item);
}
