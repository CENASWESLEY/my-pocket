import type { DailyBalance, FinanceState, Period, Summary, Transaction } from "../types";
import { getCategory } from "../config";

/** Preserve bank cash movement even when its purpose is unknown or an internal transfer. */
export function cashDelta(item: Transaction): number {
  if (item.bank || item.direction)
    return (item.direction === "in" || (item.bank?.credit ?? 0) > 0 ? 1 : -1) * item.amount;
  if (item.kind === "transfer") return 0;
  return item.kind === "income" ? item.amount : -item.amount;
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
export function categoryTotals(transactions: Transaction[]) {
  const totals = new Map<string, number>();
  for (const item of transactions)
    if (item.kind === "expense")
      totals.set(item.categoryId, (totals.get(item.categoryId) ?? 0) + item.amount);
  return [...totals]
    .map(([id, amount]) => ({ ...getCategory(id), amount }))
    .sort((a, b) => b.amount - a.amount);
}

/** Return six calendar-month summaries anchored to the selected month. */
export function monthlyHistory(transactions: Transaction[], month: string) {
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 6 + index, 1),
    );
    const key = date.toISOString().slice(0, 7);
    return {
      month: key,
      label: new Intl.DateTimeFormat("th-TH", { month: "short", timeZone: "UTC" }).format(date),
      ...summarize(selectPeriod(transactions, { mode: "month", month: key })),
    };
  });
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
