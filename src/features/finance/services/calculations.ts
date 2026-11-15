import { categoryLabel } from "./categories";
import { uiLocale } from "@/lib/i18n";
import type { Category, DailyBalance, FinanceState, Period, Summary, Transaction } from "../types";
import { DEFAULT_CATEGORIES, getCategory } from "../config";

/** Preserve bank cash movement even when its purpose is unknown or an internal transfer. */
export function cashDelta(item: Transaction): number {
  if (item.bank || item.direction)
    return (item.direction === "in" || (item.bank?.credit ?? 0) > 0 ? 1 : -1) * item.amount;
  if (item.kind === "transfer") return 0;
  return item.kind === "income" ? item.amount : -item.amount;
}

/** Owner-level cash flow excludes transfers; statement balances keep the original bank movement. */
export function externalCashDelta(item: Transaction): number {
  return item.kind === "transfer" ? 0 : cashDelta(item);
}

export function externalCashflow(transactions: Transaction[]) {
  return transactions.reduce(
    (total, item) => {
      const movement = cashDelta(item);
      if (item.kind === "transfer") {
        total.internalCount++;
        total.internalIn += Math.max(0, movement);
        total.internalOut -= Math.min(0, movement);
      } else {
        total.externalIn += Math.max(0, movement);
        total.externalOut -= Math.min(0, movement);
        total.externalNet += movement;
      }
      return total;
    },
    {
      externalIn: 0,
      externalOut: 0,
      externalNet: 0,
      internalIn: 0,
      internalOut: 0,
      internalCount: 0,
    },
  );
}

/** Filter transactions by calendar month, year, or the entire available history. */
export function selectPeriod(transactions: Transaction[], period: Period): Transaction[] {
  const prefix = period.mode === "year" ? period.month.slice(0, 4) : period.month;
  return transactions.filter((item) => period.mode === "all" || item.date.startsWith(prefix));
}

/** Summarize consumption separately from investing and internal account transfers. */
export function summarize(transactions: Transaction[]): Summary {
  return transactions.reduce<Summary>(
    (total, item) => {
      if (item.kind === "income") total.income += item.amount;
      if (item.kind === "expense") total.expenses += item.amount;
      if (item.kind === "investment") total.investment += item.amount;
      total.netCashflow += cashDelta(item);
      const movement = cashDelta(item);
      if (movement > 0) total.bankIn += movement;
      if (movement < 0) total.bankOut -= movement;
      if (item.kind === "unclassified") {
        if (movement > 0) total.unclassifiedIn += movement;
        if (movement < 0) total.unclassifiedOut -= movement;
      }
      if (!item.reviewed) total.pending += 1;
      return total;
    },
    {
      income: 0,
      expenses: 0,
      investment: 0,
      netCashflow: 0,
      pending: 0,
      bankIn: 0,
      bankOut: 0,
      unclassifiedIn: 0,
      unclassifiedOut: 0,
    },
  );
}

/** Derive a complete account-balance curve, carrying previous-period cash forward. */
export function dailyBalances(state: FinanceState, period: Period): DailyBalance[] {
  const selected = selectPeriod(state.transactions, period);
  const start =
    period.mode === "all"
      ? ([...state.transactions].sort((a, b) => a.date.localeCompare(b.date))[0]?.date ??
        `${period.month}-01`)
      : period.mode === "year"
        ? `${period.month.slice(0, 4)}-01-01`
        : `${period.month}-01`;
  let end =
    period.mode === "month"
      ? new Date(Date.UTC(Number(period.month.slice(0, 4)), Number(period.month.slice(5, 7)), 0))
      : period.mode === "year"
        ? new Date(`${period.month.slice(0, 4)}-12-31T12:00:00Z`)
        : new Date(
            `${[...selected].sort((a, b) => b.date.localeCompare(a.date))[0]?.date ?? start}T12:00:00Z`,
          );
  const coverage = state.statements
    ?.map((item) => item.periodEnd)
    .sort()
    .at(-1);
  if (coverage && end.toISOString().slice(0, 10) > coverage)
    end = new Date(`${coverage}T12:00:00Z`);
  const prior = state.transactions.filter((item) => item.date < start);
  let balance = state.openingBalance + summarize(prior).netCashflow;
  const points: DailyBalance[] = [];
  const cursor = new Date(`${start}T12:00:00Z`);
  while (
    cursor.toISOString().slice(0, 10) <= end.toISOString().slice(0, 10) &&
    points.length < 3660
  ) {
    const date = cursor.toISOString().slice(0, 10);
    const today = summarize(selected.filter((item) => item.date === date));
    balance += today.netCashflow;
    points.push({
      day: date,
      label: `${cursor.getUTCDate()}/${cursor.getUTCMonth() + 1}`,
      balance,
      income: today.income,
      expense: today.expenses,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return points;
}

/** Aggregate actual expense categories and sort by the greatest cash consumption. */
export function categoryTotals(
  transactions: Transaction[],
  categories: readonly Category[] = DEFAULT_CATEGORIES,
) {
  const totals = new Map<string, number>();
  for (const item of transactions)
    if (item.kind === "expense")
      totals.set(item.categoryId, (totals.get(item.categoryId) ?? 0) + item.amount);
  return [...totals]
    .map(([id, amount]) => {
      const category = getCategory(id, categories);
      return { ...category, label: categoryLabel(category), amount };
    })
    .sort((a, b) => b.amount - a.amount);
}

/** Include every calendar month in the available history, including gaps and year boundaries. */
export function monthlyHistory(transactions: Transaction[], coverageDates: string[] = []) {
  const months = [...transactions.map((item) => item.date), ...coverageDates]
    .map((date) => date.slice(0, 7))
    .sort();
  if (!months.length) return [];
  const first = months[0],
    last = months.at(-1)!;
  const count =
    (Number(last.slice(0, 4)) - Number(first.slice(0, 4))) * 12 +
    Number(last.slice(5)) -
    Number(first.slice(5)) +
    1;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(
      Date.UTC(Number(first.slice(0, 4)), Number(first.slice(5)) - 1 + index, 1),
    );
    const key = date.toISOString().slice(0, 7);
    return {
      month: key,
      label: new Intl.DateTimeFormat(uiLocale(), {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }).format(date),
      hasData: transactions.some((item) => item.date.startsWith(key)),
      ...summarize(selectPeriod(transactions, { mode: "month", month: key })),
      ...externalCashflow(selectPeriod(transactions, { mode: "month", month: key })),
    };
  });
}

/** Always show January–December for one calendar year, including months with no records. */
export function yearlyCashflowHistory(transactions: Transaction[], year: string) {
  return monthlyHistory(
    transactions.filter((item) => item.date.startsWith(`${year}-`)),
    [`${year}-01-01`, `${year}-12-31`],
  ).map((row) => ({
    ...row,
    label: new Intl.DateTimeFormat(uiLocale(), { month: "short", timeZone: "UTC" }).format(
      new Date(`${row.month}-01T12:00:00Z`),
    ),
  }));
}

/** Partition external receipts by the shared catalog, including user-created categories. */
export function inflowBreakdown(
  transactions: Transaction[],
  categories: readonly Category[] = DEFAULT_CATEGORIES,
) {
  const groups = new Map<string, Category & { records: Transaction[]; total: number }>();
  for (const item of transactions) {
    const incoming = externalCashDelta(item);
    if (incoming <= 0) continue;
    const category = getCategory(item.categoryId, categories);
    let group = groups.get(category.id);
    if (!group) {
      group = { ...category, label: categoryLabel(category), records: [], total: 0 };
      groups.set(category.id, group);
    }
    group.records.push(item);
    group.total += incoming;
  }
  return {
    groups: [...groups.values()].sort((a, b) => b.total - a.total || a.id.localeCompare(b.id)),
  };
}

/** Allocate by largest remainder so all integer-satang targets sum to salary. */
export function allocateSalary(salary: number, percentages: number[]): number[] {
  const raw = percentages.map((percent) => (salary * percent) / 100);
  const allocations = raw.map(Math.floor);
  const remainder = salary - allocations.reduce((sum, value) => sum + value, 0);
  if (Math.abs(percentages.reduce((sum, value) => sum + value, 0) - 100) < 0.001) {
    const order = raw
      .map((value, index) => ({ index, fraction: value - allocations[index] }))
      .sort((a, b) => b.fraction - a.fraction);
    for (let index = 0; index < remainder; index++)
      allocations[order[index % order.length].index]++;
  }
  return allocations;
}
