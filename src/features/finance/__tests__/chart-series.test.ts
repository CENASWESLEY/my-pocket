import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { overviewSeries, monthlyFlowSeries } from "../services/chart-series";
import { dailyBalances, selectPeriod } from "../services/calculations";
import { createEmptyState } from "../data/demo";
import { DAY_AXIS_KEY, MONTH_AXIS_KEY } from "@/lib/chart-axis";
import type { Transaction } from "../types";

// Exercise the installed chart library's real axis-tooltip lookup, not a mocked tooltip.
const { combineTooltipPayload } = createRequire(import.meta.url)(
  "recharts/lib/state/selectors/combiners/combineTooltipPayload.js",
);
const row = (date: string, amount: number, kind: Transaction["kind"]): Transaction => ({
  id: `${date}-${kind}`,
  date,
  amount: amount * 100,
  kind,
  categoryId: kind === "income" ? "other-income" : "food",
  description: "Chart fixture",
  note: "",
  reviewed: true,
  accountId: "manual",
  source: "manual",
  direction: kind === "income" ? "in" : "out",
});
const state = {
  ...createEmptyState(),
  transactions: [
    row("2025-02-15", 16000, "income"),
    row("2025-10-01", 584000, "income"),
    row("2025-12-31", 10000, "expense"),
    row("2026-02-15", 20000, "income"),
    row("2026-02-15", 1000, "transfer"),
    row("2026-02-16", 4000, "expense"),
  ],
};
const rows = overviewSeries(
  dailyBalances(state, { mode: "all", month: "2026-02" }),
  state.transactions,
);

test("annual and all-history flow lines aggregate each calendar month without mixing years or dropping zero-activity months", () => {
  const months = monthlyFlowSeries(rows);
  assert.equal(months.length, 13);
  assert.equal(months.find((r) => r.day === "2025-02-01")!.incoming, 1600000);
  assert.equal(months.find((r) => r.day === "2026-02-01")!.incoming, 2000000);
  assert.equal(months.find((r) => r.day === "2026-02-01")!.outgoing, 400000);
  assert.equal(months.find((r) => r.day === "2026-01-01")!.incoming, 0);
  assert.equal(
    months.reduce((s, r) => s + r.incoming, 0),
    rows.at(-1)!.cumulativeIn,
  );
  assert.equal(
    months.reduce((s, r) => s + r.outgoing, 0),
    rows.at(-1)!.cumulativeOut,
  );
  assert.equal(months.at(-1)!.cumulativeIn, rows.at(-1)!.cumulativeIn);
  assert.deepEqual(monthlyFlowSeries([]), []);
});

test("cumulative flows carry across months and years, excluding internal transfers while balances retain their physical movement", () => {
  const feb = rows.find((r) => r.day === "2026-02-15")!;
  assert.equal(feb.cumulativeIn, 62000000);
  assert.equal(feb.cumulativeOut, 1000000);
  assert.equal(feb.balance, 60900000);
  assert.equal(feb.incoming, 2000000);
  assert.equal(rows.find((r) => r.day === "2026-01-01")!.cumulativeIn, 60000000);
  assert.equal(rows.at(-1)!.cumulativeOut, 1400000);
  const period = { mode: "month" as const, month: "2026-02" };
  const selected = overviewSeries(
    dailyBalances(state, period),
    selectPeriod(state.transactions, period),
  );
  assert.equal(selected.at(-1)!.cumulativeIn, 2000000);
  assert.equal(overviewSeries([], []).length, 0);
});

test("hovering February in the second year resolves that exact date and every series, never the earlier year sharing its tick label", () => {
  const index = rows.findIndex((r) => r.day === "2026-02-15");
  assert.equal(rows[index].label, rows.find((r) => r.day === "2025-02-15")!.label);
  for (const dataKey of [
    "cumulativeIn",
    "cumulativeOut",
    "incoming",
    "outgoing",
    "balance",
  ] as const) {
    const payload = combineTooltipPayload(
      [{ settings: { dataKey } }],
      String(index),
      { chartData: rows, dataStartIndex: 0, dataEndIndex: rows.length - 1 },
      DAY_AXIS_KEY,
      rows[index][DAY_AXIS_KEY],
      (data: typeof rows, i: string) => data[Number(i)],
      "axis",
    );
    assert.equal(payload[0].payload.day, "2026-02-15");
    assert.equal(payload[0].value, rows[index][dataKey]);
  }
  const monthly = [
    { month: "2025-02", label: "Feb", value: 16000 },
    { month: "2026-02", label: "Feb", value: 20000 },
  ];
  const payload = combineTooltipPayload(
    [{ settings: { dataKey: "value" } }],
    "1",
    { chartData: monthly, dataStartIndex: 0, dataEndIndex: 1 },
    MONTH_AXIS_KEY,
    "2026-02",
    (data: typeof monthly, i: string) => data[Number(i)],
    "axis",
  );
  assert.equal(payload[0].payload.month, "2026-02");
  assert.equal(payload[0].value, 20000);
});
