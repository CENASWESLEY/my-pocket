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
