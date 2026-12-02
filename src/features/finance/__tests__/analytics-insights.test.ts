import assert from "node:assert/strict";
import test from "node:test";
import {
  analyticsInsights,
  cashflowGroups,
  filterInsightRows,
  weekday,
} from "@/features/analytics/services/insights";
import { DEFAULT_CATEGORIES } from "../config";
import type { Transaction } from "../types";
const base: Transaction = {
  id: "salary",
  date: "2025-12-01",
  description: "Test",
  amount: 100000,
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
    id: "skin",
    date: "2026-01-05",
    amount: 3000,
    kind: "expense",
    categoryId: "shopping-skincare",
    direction: "out",
  },
  {
    ...base,
    id: "parent",
    date: "2026-01-06",
    amount: 2000,
    kind: "expense",
    categoryId: "shopping",
    direction: "out",
  },
  {
    ...base,
    id: "investment",
    date: "2026-01-05",
    amount: 5000,
    kind: "investment",
    categoryId: "investment",
    direction: "out",
  },
  {
    ...base,
    id: "pending",
    date: "2026-03-02",
    amount: 1000,
    kind: "unclassified",
    categoryId: "uncategorized",
    direction: "out",
  },
  {
    ...base,
    id: "transfer",
    date: "2026-02-01",
    amount: 999999,
    kind: "transfer",
    categoryId: "transfer",
    direction: "out",
  },
];
test("comparison pies partition every external cash movement once, including investment and pending outflows", () => {
  const data = analyticsInsights(rows, { mode: "all", month: "2026-01" }, DEFAULT_CATEGORIES);
  assert.equal(
    data.incoming.reduce((s, g) => s + g.amount, 0),
    data.report.flows.externalIn,
  );
  assert.equal(
    data.outgoing.reduce((s, g) => s + g.amount, 0),
    11000,
  );
  assert.equal(data.outgoing.find((g) => g.id === "shopping")!.amount, 5000);
  assert.equal(data.outgoing.flatMap((g) => g.records).length, 4);
  assert.equal(new Set(data.outgoing.flatMap((g) => g.records).map((t) => t.id)).size, 4);
  assert.ok(!data.outgoing.flatMap((g) => g.records).some((t) => t.id === "transfer"));
});
test("treemap and weekday heatmap count expenses only, keep leaf identity, and preserve year boundaries and empty months", () => {
  const data = analyticsInsights(rows, { mode: "all", month: "2026-01" }, DEFAULT_CATEGORIES);
  assert.deepEqual(data.months, ["2025-12", "2026-01", "2026-02", "2026-03"]);
  assert.equal(
    data.leaves.reduce((s, l) => s + l.amount, 0),
    5000,
  );
  assert.deepEqual(
    data.leaves.map((l) => l.id),
    ["shopping-skincare", "shopping"],
  );
  assert.equal(
    data.heatmap.reduce((s, c) => s + c.amount, 0),
    5000,
  );
  assert.equal(data.heatmap.find((c) => c.month === "2026-01" && c.weekday === 0)!.amount, 3000);
  assert.equal(weekday("2026-01-05"), 0);
  assert.equal(data.activeExpenseDays, 2);
  assert.equal(data.averagePerRecordedExpenseDay, 2500);
  assert.equal(
    data.expenseDays.reduce((s, d) => s + d.count, 0),
    2,
  );
  assert.equal(data.report.timeline.at(-1)!.cumulativeNet, 89000);
});
test("chart filters affect one column, include parent descendants, and never select hidden or internal rows", () => {
  const filter = {
    direction: "out" as const,
    categoryId: "shopping",
    month: "2026-01",
    weekday: 0,
    expensesOnly: true,
  };
  const out = filterInsightRows(rows, filter, "out", DEFAULT_CATEGORIES);
  assert.deepEqual(
    out.map((r) => r.id),
    ["skin"],
  );
  assert.deepEqual(
    filterInsightRows(rows, filter, "in", DEFAULT_CATEGORIES).map((r) => r.id),
    ["salary"],
  );
  assert.deepEqual(
    filterInsightRows(
      rows,
      { direction: "out", day: "2026-01-06", expensesOnly: true },
      "out",
      DEFAULT_CATEGORIES,
    ).map((r) => r.id),
    ["parent"],
  );
  assert.equal(cashflowGroups(out, "out", DEFAULT_CATEGORIES)[0].amount, 3000);
  assert.deepEqual(
    filterInsightRows(
      rows,
      { direction: "out", categoryId: "shopping", exactCategory: true },
      "out",
      DEFAULT_CATEGORIES,
    ).map((r) => r.id),
    ["parent"],
  );
});
test("empty periods remain empty and calculating charts never mutates transaction amounts or categories", () => {
  const before = structuredClone(rows),
    data = analyticsInsights(rows, { mode: "year", month: "2024-02" }, DEFAULT_CATEGORIES);
  assert.equal(data.months.length, 12);
  assert.equal(data.incoming.length, 0);
  assert.equal(data.outgoing.length, 0);
  assert.equal(data.leaves.length, 0);
  assert.equal(data.averagePerRecordedExpenseDay, 0);
  assert.deepEqual(rows, before);
});
