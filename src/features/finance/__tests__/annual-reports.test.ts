import assert from "node:assert/strict";
import test from "node:test";
import { externalCashflow, inflowBreakdown, yearlyCashflowHistory } from "../services/calculations";
import type { Transaction } from "../types";

function record(
  id: string,
  date: string,
  amount: number,
  direction: "in" | "out",
  categoryId: string,
  kind: Transaction["kind"] = "income",
): Transaction {
  return {
    id,
    date,
    amount,
    direction,
    categoryId,
    kind,
    description: id,
    note: "",
    reviewed: true,
    source: "manual",
    accountId: "scb-main",
  };
}

test("annual chart always has January–December and never mixes totals from another year", () => {
  const rows = [
    record("previous", "2025-12-31", 99900, "in", "salary"),
    record("salary", "2026-02-01", 3000000, "in", "salary"),
    record("food", "2026-02-02", 4500, "out", "food", "expense"),
    record("transfer", "2026-02-03", 100000, "out", "transfer", "transfer"),
    record("next", "2027-01-01", 99900, "in", "salary"),
  ];
  const history = yearlyCashflowHistory(rows, "2026");
  assert.equal(history.length, 12);
  assert.deepEqual(
    history.map((row) => row.month),
    Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`),
  );
  assert.equal(history[0].hasData, false);
  assert.equal(history[1].externalIn, 3000000);
  assert.equal(history[1].externalOut, 4500);
  assert.equal(
    history.reduce((total, row) => total + row.externalIn, 0),
    3000000,
  );
  assert.equal(yearlyCashflowHistory([], "2024").length, 12);
  assert.ok(
    yearlyCashflowHistory([], "2024").every(
      (row) => !row.hasData && row.externalIn === 0 && row.externalOut === 0,
    ),
  );
});

test("salary and other incoming cash are disjoint, preserve records and reconcile to total external inflow", () => {
  const rows = [
    record("salary", "2026-01-01", 3000000, "in", "salary"),
    record("family", "2026-01-02", 800000, "in", "other-income"),
    record("unknown", "2026-01-03", 5000, "in", "uncategorized", "unclassified"),
    record("internal", "2026-01-04", 100000, "in", "salary", "transfer"),
    record("out", "2026-01-05", 1000, "out", "salary", "expense"),
  ];
  const snapshot = structuredClone(rows);
  const { groups } = inflowBreakdown(rows);
  assert.deepEqual(
    groups.find((g) => g.id === "salary")!.records.map((row) => row.id),
    ["salary"],
  );
  assert.deepEqual(
    groups.filter((g) => g.id !== "salary").flatMap((g) => g.records.map((row) => row.id)),
    ["family", "unknown"],
  );
  assert.equal(groups.find((g) => g.id === "salary")!.total, 3000000);
  assert.equal(
    groups.filter((g) => g.id !== "salary").reduce((sum, g) => sum + g.total, 0),
    805000,
  );
  assert.equal(
    groups.reduce((sum, g) => sum + g.total, 0),
    externalCashflow(rows).externalIn,
  );
  assert.deepEqual(rows, snapshot);
  assert.equal(groups.find((g) => g.id === "salary")!.records[0], rows[0]);
});
