import type { FinanceState, Transaction } from "../types";

/** Statement rows retain bank reconciliation; personal/manual CSV records can be removed reversibly. */
export function canTrashTransaction(t: Transaction): boolean {
  return !t.bank && t.source !== "scb";
}

export function trashTransaction(state: FinanceState, id: string): FinanceState {
  const transaction = state.transactions.find((t) => t.id === id);
  if (!transaction || !canTrashTransaction(transaction)) return state;
  return {
    ...state,
    transactions: state.transactions.filter((t) => t.id !== id),
    deletedTransactions: [
      { id: crypto.randomUUID(), transaction, deletedAt: new Date().toISOString() },
      ...(state.deletedTransactions ?? []),
    ],
  };
}

/** Restore the exact record, never overwrite a newer active record sharing its ID. */
export function restoreTransaction(state: FinanceState, trashId: string): FinanceState {
  const entry = state.deletedTransactions?.find((t) => t.id === trashId);
  if (!entry || state.transactions.some((t) => t.id === entry.transaction.id)) return state;
  return {
    ...state,
    transactions: [...state.transactions, entry.transaction],
    deletedTransactions: state.deletedTransactions!.filter((t) => t.id !== trashId),
  };
}
