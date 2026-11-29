import type { Category, Period, Transaction } from "@/features/finance/types";
import {
  categoryTotals,
  externalCashflow,
  monthlyHistory,
  selectPeriod,
  summarize,
  yearlyCashflowHistory,
} from "@/features/finance/services/calculations";
import { categoryLabel } from "@/features/finance/services/categories";
import { tr, yearOffset } from "@/lib/i18n";
import { monthLabel } from "@/lib/format";

export function reportPeriodLabel(period: Period) {
  return period.mode === "month"
    ? monthLabel(period.month)
    : period.mode === "year"
      ? `${tr("ปี")} ${Number(period.month.slice(0, 4)) + yearOffset()}`
      : tr("ข้อมูลทั้งหมดที่มี");
}

/** Export uses the exact same period filter and accounting functions as the live analytics. */
export function analyticsReport(
  allTransactions: Transaction[],
  period: Period,
  catalog: readonly Category[],
) {
  const transactions = selectPeriod(allTransactions, period).sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.bank?.time ?? "").localeCompare(b.bank?.time ?? "") ||
      a.id.localeCompare(b.id),
  );
  const flows = externalCashflow(transactions);
  let series: { key: string; label: string; incoming: number; outgoing: number; count: number }[];
  if (period.mode === "month") {
    const days = new Date(
      Date.UTC(Number(period.month.slice(0, 4)), Number(period.month.slice(5)), 0),
    ).getUTCDate();
    const byDate = new Map<string, Transaction[]>();
    for (const t of transactions) byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]);
    series = Array.from({ length: days }, (_, i) => {
      const key = `${period.month}-${String(i + 1).padStart(2, "0")}`;
      const rows = byDate.get(key) ?? [],
        day = externalCashflow(rows);
      return {
        key,
        label: String(i + 1),
        incoming: day.externalIn,
        outgoing: day.externalOut,
        count: rows.length,
      };
    });
  } else {
    const rows =
      period.mode === "year"
        ? yearlyCashflowHistory(transactions, period.month.slice(0, 4))
        : monthlyHistory(transactions);
    series = rows.map((row) => ({
      key: row.month,
      label: row.label,
      incoming: row.externalIn,
      outgoing: row.externalOut,
      count: transactions.filter((t) => t.date.startsWith(row.month)).length,
    }));
  }
  let incoming = 0,
    outgoing = 0;
  const timeline = series.map((row) => {
    incoming += row.incoming;
    outgoing += row.outgoing;
    return {
      ...row,
      cumulativeIn: incoming,
      cumulativeOut: outgoing,
      cumulativeNet: incoming - outgoing,
    };
  });
  const expenses = categoryTotals(transactions, catalog).map((root) => {
    const children = catalog.filter((c) => c.parentId === root.id);
    const childRows = [
      { id: root.id, label: tr("ยังไม่แยกหมวดย่อย") },
      ...children.map((c) => ({ id: c.id, label: categoryLabel(c) })),
    ];
    return {
      ...root,
      children: children.length
        ? childRows
            .map((c) => ({
              ...c,
              amount: transactions
                .filter((t) => t.kind === "expense" && t.categoryId === c.id)
                .reduce((s, t) => s + t.amount, 0),
            }))
            .filter((c) => c.amount > 0)
        : [],
    };
  });
  return {
    period: { ...period },
    label: reportPeriodLabel(period),
    transactions,
    flows,
    summary: summarize(transactions),
    timeline,
    expenses,
    start: transactions[0]?.date,
    end: transactions.at(-1)?.date,
  };
}
export type AnalyticsReport = ReturnType<typeof analyticsReport>;
