import assert from "node:assert/strict";
import test from "node:test";
import { analyticsReport } from "@/features/analytics/services/report";
import { DEFAULT_CATEGORIES } from "../config";
import type { Transaction } from "../types";

const base: Transaction = {
  id: "a",
  date: "2025-12-10",
  description: "Test",
  amount: 10000,
  kind: "income",
  categoryId: "salary",
  note: "",
  reviewed: true,
  accountId: "scb-main",
  source: "manual",
  direction: "in",
};
const rows: Transaction[] = [
  base,
  {
    ...base,
    id: "b",
    date: "2026-01-12",
    amount: 3000,
    kind: "expense",
    categoryId: "shopping-skincare",
    direction: "out",
  },
  {
    ...base,
    id: "c",
    date: "2026-01-13",
    amount: 2000,
    kind: "expense",
    categoryId: "shopping",
    direction: "out",
  },
  {
    ...base,
    id: "d",
    date: "2026-01-14",
    amount: 1000,
    kind: "investment",
    categoryId: "investment",
    direction: "out",
  },
  {
    ...base,
    id: "e",
    date: "2026-01-15",
    amount: 50000,
    kind: "transfer",
    categoryId: "transfer",
    direction: "out",
  },
  { ...base, id: "f", date: "2026-03-01", amount: 20000 },
];
test("monthly PDF report uses the same selected rows and excludes internal transfers from cashflow", () => {
  const report = analyticsReport(rows, { mode: "month", month: "2026-01" }, DEFAULT_CATEGORIES);
  assert.equal(report.transactions.length, 4);
  assert.equal(report.timeline.length, 31);
  assert.equal(report.flows.externalOut, 6000);
  assert.equal(report.flows.externalNet, -6000);
  assert.equal(report.summary.expenses, 5000);
  assert.equal(report.summary.investment, 1000);
  assert.equal(report.flows.internalCount, 1);
  assert.equal(report.timeline.at(-1)!.cumulativeNet, -6000);
});
test("yearly and all-history reports keep month/year identity, gaps and continuous cumulative totals", () => {
  const year = analyticsReport(rows, { mode: "year", month: "2026-01" }, DEFAULT_CATEGORIES);
  assert.equal(year.timeline.length, 12);
  assert.equal(year.timeline[0].key, "2026-01");
  assert.equal(year.timeline[1].count, 0);
  assert.equal(year.timeline.at(-1)!.cumulativeNet, 14000);
  const all = analyticsReport(rows, { mode: "all", month: "2026-01" }, DEFAULT_CATEGORIES);
  assert.equal(all.timeline.length, 4);
  assert.equal(all.timeline[0].key, "2025-12");
  assert.equal(all.timeline[1].cumulativeIn, 10000);
  assert.equal(all.timeline.at(-1)!.cumulativeIn, 30000);
  assert.equal(all.timeline.at(-1)!.cumulativeNet, all.flows.externalNet);
});
test("PDF category breakdown counts supplemental and unassigned expenses exactly once without modifying the source", () => {
  const original = structuredClone(rows);
  const report = analyticsReport(rows, { mode: "all", month: "2026-01" }, DEFAULT_CATEGORIES);
  const shopping = report.expenses.find((c) => c.id === "shopping")!;
  assert.equal(shopping.amount, 5000);
  assert.deepEqual(
    shopping.children.map((c) => [c.id, c.amount]),
    [
      ["shopping", 2000],
      ["shopping-skincare", 3000],
    ],
  );
  assert.equal(
    shopping.children.reduce((sum, c) => sum + c.amount, 0),
    shopping.amount,
  );
  assert.deepEqual(rows, original);
});
test("empty periods and leap-year months produce a valid zero report without invented transactions", () => {
  const report = analyticsReport(rows, { mode: "month", month: "2024-02" }, DEFAULT_CATEGORIES);
  assert.equal(report.timeline.length, 29);
  assert.equal(report.transactions.length, 0);
  assert.equal(report.flows.externalNet, 0);
  assert.equal(report.start, undefined);
});
