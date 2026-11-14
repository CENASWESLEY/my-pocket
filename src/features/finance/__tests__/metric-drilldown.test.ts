import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import { externalCashflow, dailyBalances } from "../services/calculations";
import { metricDrilldown, metricLocation, readMetricLocation } from "../services/metric-drilldown";
const state = createEmptyState();
state.openingBalance = 10000;
state.transactions = [
  { id: "prior", date: "2026-10-01", amount: 5000, kind: "income", direction: "in" },
  { id: "in", date: "2026-11-01", amount: 8000, kind: "unclassified", direction: "in" },
  { id: "expense", date: "2026-11-02", amount: 1200, kind: "expense", direction: "out" },
  { id: "investment", date: "2026-11-03", amount: 1500, kind: "investment", direction: "out" },
  { id: "transfer", date: "2026-11-04", amount: 900, kind: "transfer", direction: "out" },
  { id: "future", date: "2026-12-01", amount: 2000, kind: "expense", direction: "out" },
].map((t) => ({
  ...t,
  description: t.id,
  categoryId: "uncategorized",
  note: "",
  reviewed: false,
  accountId: "manual",
  source: "manual",
})) as typeof state.transactions;
test("metric payload preserves Gregorian month/year and scope through refresh and rejects malformed links", () => {
  for (const mode of ["month", "year", "all"] as const) {
    const period = { mode, month: "2026-11" };
    assert.deepEqual(readMetricLocation("#" + metricLocation(period, "out")), {
      period,
      metric: "out",
    });
  }
  assert.equal(readMetricLocation("#transactions?mode=month&month=2026-99&metric=out"), null);
  assert.equal(readMetricLocation("#transactions?mode=month&month=2026-11&metric=unknown"), null);
});
test("November outflow drilldown contains exactly the contributing transactions, including investing and excluding internal transfers", () => {
  const p = { mode: "month" as const, month: "2026-11" };
  const r = metricDrilldown(state, p, "out");
  assert.deepEqual(
    r.rows.map((t) => t.id),
    ["expense", "investment"],
  );
  assert.equal(r.value, 2700);
  assert.equal(metricDrilldown(state, p, "in").value, 8000);
  assert.equal(
    metricDrilldown(state, p, "net").value,
    externalCashflow(state.transactions.filter((t) => t.date.startsWith(p.month))).externalNet,
  );
  const closing = metricDrilldown(state, p, "balance");
  assert.equal(closing.carry, 15000);
  assert.equal(closing.value, dailyBalances(state, p).at(-1)?.balance);
  assert.ok(closing.rows.some((t) => t.id === "transfer"));
});
