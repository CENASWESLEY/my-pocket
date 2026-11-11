import assert from "node:assert/strict";
import test from "node:test";
import {
  cashDelta,
  dailyBalances,
  externalCashflow,
  monthlyHistory,
} from "../services/calculations";
import { createEmptyState } from "../data/demo";
import type { Transaction } from "../types";

function row(
  id: string,
  amount: number,
  kind: Transaction["kind"],
  direction: "in" | "out",
  date = "2026-10-01",
): Transaction {
  return {
    id,
    amount,
    kind,
    direction,
    date,
    description: id,
    categoryId: "uncategorized",
    accountId: "scb-main",
    source: "manual",
    note: "",
    reviewed: true,
  };
}
test("one-sided own-account transfer reduces the bank balance without counting as external spending", () => {
  const transfer = row("to-dime", 30000, "transfer", "out");
  const expense = row("food", 5000, "expense", "out");
  const income = row("salary", 100000, "income", "in");
  assert.equal(cashDelta(transfer), -30000);
  assert.deepEqual(externalCashflow([transfer, expense, income]), {
    externalIn: 100000,
    externalOut: 5000,
    externalNet: 95000,
    internalIn: 0,
    internalOut: 30000,
    internalCount: 1,
  });
  const state = createEmptyState();
  state.transactions = [income, transfer, expense];
  assert.equal(dailyBalances(state, { mode: "month", month: "2026-10" }).at(-1)?.balance, 65000);
});
test("transfer legs across months are excluded individually and never create invented counterpart records", () => {
  const rows = [
    row("send", 25000, "transfer", "out", "2026-09-30"),
    row("receive", 25000, "transfer", "in", "2026-10-01"),
  ];
  const history = monthlyHistory(rows);
  assert.deepEqual(
    history.map((m) => [m.externalIn, m.externalOut, m.externalNet]),
    [
      [0, 0, 0],
      [0, 0, 0],
    ],
  );
  assert.equal(history[0].bankOut, 25000);
  assert.equal(history[1].bankIn, 25000);
  assert.equal(rows.length, 2);
});
test("reclassifying an outflow as internal changes the overview but preserves raw bank movement", () => {
  const original = row("own-account", 15000, "expense", "out");
  const corrected = { ...original, kind: "transfer" as const };
  assert.equal(externalCashflow([original]).externalOut, 15000);
  assert.equal(externalCashflow([corrected]).externalOut, 0);
  assert.equal(cashDelta(original), cashDelta(corrected));
});
