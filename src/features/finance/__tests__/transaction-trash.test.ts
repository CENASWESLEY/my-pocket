import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import { isFinanceState } from "../services/repository";
import { trashTransaction, restoreTransaction } from "../services/transaction-trash";
import { summarize } from "../services/calculations";
import type { Transaction } from "../types";

const manual: Transaction = {
  id: "manual",
  date: "2025-07-01",
  description: "Monthly expense note",
  amount: 1571800,
  kind: "expense",
  categoryId: "uncategorized",
  note: "My original note",
  reviewed: true,
  accountId: "manual",
  source: "manual",
  fingerprint: "original-key",
};

test("manual deletion is recoverable, excluded from totals and preserved by JSON backup without changing other records", () => {
  const income: Transaction = { ...manual, id: "income", kind: "income", amount: 1328500 };
  const state = { ...createEmptyState(), transactions: [manual, income] };
  assert.ok(isFinanceState(state));
  const deleted = trashTransaction(state, manual.id);
  assert.equal(state.transactions.length, 2);
  assert.deepEqual(deleted.transactions, [income]);
  assert.equal(deleted.transactions[0], income);
  assert.equal(summarize(deleted.transactions).expenses, 0);
  assert.equal(deleted.deletedTransactions?.[0].transaction, manual);
  assert.equal(deleted.rules, state.rules);
  assert.equal(deleted.statements, state.statements);
  const backup = JSON.parse(JSON.stringify(deleted));
  assert.ok(isFinanceState(backup));
  const restored = restoreTransaction(backup, backup.deletedTransactions![0].id);
  assert.deepEqual(
    restored.transactions.find((t) => t.id === manual.id),
    manual,
  );
  assert.deepEqual(summarize(restored.transactions), summarize(state.transactions));
  assert.equal(restored.deletedTransactions?.length, 0);
});

test("trash rejects bank statement removal, duplicate restoration and corrupted archived money", () => {
  const bank: Transaction = { ...manual, id: "bank", source: "scb" };
  const state = { ...createEmptyState(), transactions: [manual, bank] };
  assert.equal(trashTransaction(state, "missing"), state);
  assert.equal(trashTransaction(state, "bank"), state);
  const deleted = trashTransaction(state, "manual");
  assert.equal(trashTransaction(deleted, "manual"), deleted);
  assert.equal(restoreTransaction(deleted, "missing"), deleted);
  const conflicting = {
    ...deleted,
    transactions: [...deleted.transactions, { ...manual, note: "Newer" }],
  };
  assert.equal(restoreTransaction(conflicting, deleted.deletedTransactions![0].id), conflicting);
  const corrupted = JSON.parse(JSON.stringify(deleted));
  corrupted.deletedTransactions[0].transaction.amount = -1;
  assert.equal(isFinanceState(corrupted), false);
  corrupted.deletedTransactions[0].transaction.amount = manual.amount;
  corrupted.deletedTransactions.push(corrupted.deletedTransactions[0]);
  assert.equal(isFinanceState(corrupted), false);
});
