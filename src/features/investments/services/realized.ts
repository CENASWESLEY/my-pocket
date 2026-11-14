import type { InvestmentLedger, RealizedTrade } from "../types";
import { positions } from "./ledger";
export type { RealizedTrade } from "../types";

/** Actual Sell executions, once each. Reused principal creates turnover, not new capital. */
export function saleTurnover(
  ledger: InvestmentLedger,
  currency: string,
  year = "all",
  symbol = "all",
) {
  const rows = ledger.entries
    .filter(
      (e) =>
        e.side === "Sell" &&
        e.currency === currency &&
        (year === "all" || e.time.startsWith(year + "-")) &&
        (symbol === "all" || e.symbol === symbol),
    )
    .sort((a, b) => b.time.localeCompare(a.time));
  const gross = rows.reduce((s, e) => s + e.quantity * e.price, 0);
  const fees = rows.reduce((s, e) => s + e.commission, 0);
  return { rows, gross, fees, net: gross - fees };
}

/** Expose the ledger's actual lot matching, once, without a second profit calculation. */
export function realizedTradeHistory(ledger: InvestmentLedger): RealizedTrade[] {
  return positions(ledger)
    .flatMap((p) =>
      p.realizedTrades.map((r) => ({
        ...r,
        reviewRequired: r.reviewRequired || !!p.reviewRequired || p.shortEntries.length > 0,
      })),
    )
    .sort((a, b) => b.time.localeCompare(a.time));
}
