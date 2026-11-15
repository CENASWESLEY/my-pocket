import assert from "node:assert/strict";
import test from "node:test";
import { categorizeTransactions, canCategorizeTogether } from "../services/bulk-category";
import { cashDelta, summarize, externalCashflow } from "../services/calculations";
import { applyScbCategories } from "@/features/import/services/scb";
import { createEmptyState } from "../data/demo";
import type { Transaction } from "../types";

const pending: Transaction = {
  id: "a",
  date: "2026-03-30",
  description: "Bill payment",
  amount: 11900,
  kind: "unclassified",
  categoryId: "uncategorized",
  note: "My note",
  reviewed: false,
  accountId: "scb-main",
  source: "scb",
  direction: "out",
};

test("bulk corrections preserve source cash, evidence and unselected records while moving pending outflows into expenses", () => {
  const records = [
    pending,
    { ...pending, id: "b", amount: 25400 },
    { ...pending, id: "other-month", date: "2026-04-01" },
  ];
  const before = JSON.stringify(records);
  const next = categorizeTransactions(records, ["a", "b"], "food", "2026-11-15T00:00:00Z");
  assert.equal(JSON.stringify(records), before);
  assert.equal(next[2], records[2]);
  assert.equal(summarize(next).expenses, 37300);
  assert.equal(summarize(next).netCashflow, summarize(records).netCashflow);
  assert.deepEqual(externalCashflow(next), externalCashflow(records));
  for (const t of next.slice(0, 2)) {
    const original = records.find((r) => r.id === t.id)!;
    assert.equal(t.categoryId, "food");
    assert.equal(t.kind, "expense");
    assert.equal(t.note, original.note);
    assert.equal(t.bank, original.bank);
    assert.deepEqual(t.original, {
      date: original.date,
      description: original.description,
      amount: original.amount,
    });
    assert.equal(t.amount, original.amount);
    assert.equal(t.reviewed, true);
  }
  const stored = { ...createEmptyState(), transactions: next };
  const classified = applyScbCategories(stored);
  assert.equal(classified.transactions[0], next[0]);
  assert.equal(classified.transactions[1], next[1]);
});

test("bulk categorization validates the whole selection and preserves cash direction when moving manual entries to transfers", () => {
  const credit: Transaction = {
    ...pending,
    id: "credit",
    direction: "in",
    kind: "income",
    categoryId: "other-income",
  };
  assert.equal(canCategorizeTogether([credit], "food"), false);
  assert.equal(canCategorizeTogether([pending], "salary"), false);
  for (const ids of [[], ["missing"], ["a", "missing"], ["a", "a"]])
    assert.throws(() => categorizeTransactions([pending], ids, "food"));
  assert.throws(() => categorizeTransactions([pending, credit], ["a", "credit"], "food"));
  assert.throws(() => categorizeTransactions([pending], ["a"], "unknown"));
  assert.throws(() => categorizeTransactions([{ ...pending, kind: "transfer" }], ["a"], "food"));
  const manual: Transaction = { ...pending, source: "manual", direction: undefined };
  const [moved] = categorizeTransactions([manual], ["a"], "transfer");
  assert.equal(moved.kind, "transfer");
  assert.equal(cashDelta(moved), cashDelta(manual));
  assert.equal(externalCashflow([moved]).externalOut, 0);
  const [salary] = categorizeTransactions([credit], ["credit"], "salary");
  assert.equal(salary.kind, "income");
  assert.equal(salary.categoryId, "salary");
});
