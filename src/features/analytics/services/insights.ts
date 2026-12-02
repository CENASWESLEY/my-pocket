import type { Category, Period, Transaction } from "@/features/finance/types";
import { externalCashDelta } from "@/features/finance/services/cash-movement";
import {
  categoryLabel,
  categoryPath,
  isInCategory,
  rootCategory,
} from "@/features/finance/services/categories";
import { getCategory } from "@/features/finance/config";
import { tr } from "@/lib/i18n";
import { analyticsReport } from "./report";

export type CashDirection = "in" | "out";
export type InsightFilter = {
  direction: CashDirection;
  categoryId?: string;
  exactCategory?: boolean;
  month?: string;
  weekday?: number;
  day?: string;
  expensesOnly?: boolean;
};
export function weekday(date: string) {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** Filters apply to one side of the comparison; the opposite column remains available. */
export function filterInsightRows(
  rows: Transaction[],
  filter: InsightFilter | null,
  direction: CashDirection,
  catalog: readonly Category[],
) {
  return rows.filter((t) => {
    const delta = externalCashDelta(t);
    if (direction === "in" ? delta <= 0 : delta >= 0) return false;
    if (!filter || filter.direction !== direction) return true;
    return (
      (!filter.categoryId ||
        (filter.exactCategory
          ? t.categoryId === filter.categoryId
          : isInCategory(t.categoryId, filter.categoryId, catalog))) &&
      (!filter.month || t.date.startsWith(filter.month)) &&
      (filter.weekday === undefined || weekday(t.date) === filter.weekday) &&
      (!filter.day || t.date === filter.day) &&
      (!filter.expensesOnly || t.kind === "expense")
    );
  });
}

/** Each external cash movement belongs to exactly one root and one side, including investments and pending items. */
export function cashflowGroups(
  rows: Transaction[],
  direction: CashDirection,
  catalog: readonly Category[],
) {
  const groups = new Map<
    string,
    { id: string; name: string; amount: number; color: string; records: Transaction[] }
  >();
  for (const t of rows) {
    const delta = externalCashDelta(t);
    if (direction === "in" ? delta <= 0 : delta >= 0) continue;
    const category = rootCategory(t.categoryId, catalog);
    let group = groups.get(category.id);
    if (!group) {
      group = {
        id: category.id,
        name: categoryLabel(category),
        amount: 0,
        color: category.color,
        records: [],
      };
      groups.set(category.id, group);
    }
    group.amount += Math.abs(delta);
    group.records.push(t);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
}

export function analyticsInsights(
  rows: Transaction[],
  period: Period,
  catalog: readonly Category[],
) {
  const report = analyticsReport(rows, period, catalog);
  const incoming = cashflowGroups(report.transactions, "in", catalog),
    outgoing = cashflowGroups(report.transactions, "out", catalog);
  const leaves = new Map<
    string,
    { id: string; name: string; path: string; amount: number; color: string; count: number }
  >();
  const months = period.mode === "month" ? [period.month] : report.timeline.map((r) => r.key);
  const cells = new Map<string, { month: string; weekday: number; amount: number; count: number }>(
    months.flatMap((month) =>
      Array.from(
        { length: 7 },
        (_, day) => [`${month}:${day}`, { month, weekday: day, amount: 0, count: 0 }] as const,
      ),
    ),
  );
  const activeDays = new Set<string>();
  const days = new Map<string, { day: string; amount: number; count: number }>();
  for (const t of report.transactions) {
    if (t.kind !== "expense") continue;
    activeDays.add(t.date);
    const daily = days.get(t.date) ?? { day: t.date, amount: 0, count: 0 };
    daily.amount += t.amount;
    daily.count++;
    days.set(t.date, daily);
    const category = getCategory(t.categoryId, catalog);
    const unassigned = !category.parentId && catalog.some((c) => c.parentId === category.id);
    const leaf = leaves.get(category.id) ?? {
      id: category.id,
      name: unassigned ? tr("ยังไม่แยกหมวดย่อย") : categoryLabel(category),
      path: unassigned
        ? `${categoryLabel(category)} · ${tr("ยังไม่แยกหมวดย่อย")}`
        : categoryPath(category, catalog),
      amount: 0,
      color: category.color,
      count: 0,
    };
    leaf.amount += t.amount;
    leaf.count++;
    leaves.set(category.id, leaf);
    const cell = cells.get(`${t.date.slice(0, 7)}:${weekday(t.date)}`);
    if (cell) {
      cell.amount += t.amount;
      cell.count++;
    }
  }
  return {
    report,
    incoming,
    outgoing,
    leaves: [...leaves.values()].sort((a, b) => b.amount - a.amount),
    months,
    heatmap: [...cells.values()],
    expenseDays: [...days.values()],
    activeExpenseDays: activeDays.size,
    averagePerRecordedExpenseDay: activeDays.size ? report.summary.expenses / activeDays.size : 0,
  };
}
export type AnalyticsInsights = ReturnType<typeof analyticsInsights>;
