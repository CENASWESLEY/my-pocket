import type { FinanceState, Period } from "../types";
import { cashDelta, dailyBalances, selectPeriod } from "./calculations";
export type MetricScope = "in" | "out" | "net" | "balance" | "investment";
const scopes: MetricScope[] = ["in", "out", "net", "balance", "investment"];
export function metricLocation(period: Period, metric: MetricScope) {
  return `transactions?${new URLSearchParams({ mode: period.mode, month: period.month, metric })}`;
}
export function readMetricLocation(hash: string): { period: Period; metric: MetricScope } | null {
  const [section, query] = hash.replace(/^#/, "").split("?");
  if (section !== "transactions" || !query) return null;
  const params = new URLSearchParams(query),
    mode = params.get("mode"),
    month = params.get("month"),
    metric = params.get("metric");
  if (
    !mode ||
    !["month", "year", "all"].includes(mode) ||
    !month ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    !scopes.includes(metric as MetricScope)
  )
    return null;
  return { period: { mode: mode as Period["mode"], month }, metric: metric as MetricScope };
}
/** Use the very same cash movements as overview, including uncategorized entries. */
export function metricDrilldown(state: FinanceState, period: Period, scope: MetricScope) {
  const selected = selectPeriod(state.transactions, period);
  const last = scope === "balance" ? dailyBalances(state, period).at(-1) : undefined;
  const rows = selected.filter((t) =>
    scope === "balance"
      ? !!last && t.date <= last.day
      : scope === "investment"
        ? t.kind === "investment"
        : t.kind !== "transfer" &&
          (scope === "net" || (scope === "in" ? cashDelta(t) > 0 : cashDelta(t) < 0)),
  );
  const movement = rows.reduce((sum, t) => sum + cashDelta(t), 0);
  const value =
    scope === "balance"
      ? (last?.balance ?? state.openingBalance)
      : scope === "out"
        ? -movement
        : scope === "investment"
          ? rows.reduce((sum, t) => sum + t.amount, 0)
          : movement;
  return { rows, value, carry: scope === "balance" ? value - movement : 0 };
}
