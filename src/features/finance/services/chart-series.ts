import type { DailyBalance, Transaction } from "../types";
import { externalCashDelta } from "./calculations";

/** Accumulate over the selected timeline once, without resetting at month/year boundaries. */
export function overviewSeries(data: DailyBalance[], transactions: Transaction[]) {
  const daily = new Map<string, { incoming: number; outgoing: number }>();
  for (const t of transactions) {
    const row = daily.get(t.date) ?? { incoming: 0, outgoing: 0 };
    const delta = externalCashDelta(t);
    if (delta > 0) row.incoming += delta;
    else row.outgoing -= delta;
    daily.set(t.date, row);
  }
  let cumulativeIn = 0,
    cumulativeOut = 0;
  return data.map((d) => {
    const row = daily.get(d.day) ?? { incoming: 0, outgoing: 0 };
    cumulativeIn += row.incoming;
    cumulativeOut += row.outgoing;
    return { ...d, ...row, cumulativeIn, cumulativeOut };
  });
}

/** Monthly totals for annual/all-history flow lines, including zero-activity months. */
export function monthlyFlowSeries(rows: ReturnType<typeof overviewSeries>) {
  const months = new Map<string, ReturnType<typeof overviewSeries>[number]>();
  for (const row of rows) {
    const month = row.day.slice(0, 7);
    const previous = months.get(month);
    months.set(month, {
      ...row,
      day: `${month}-01`,
      incoming: (previous?.incoming ?? 0) + row.incoming,
      outgoing: (previous?.outgoing ?? 0) + row.outgoing,
    });
  }
  return [...months.values()];
}
