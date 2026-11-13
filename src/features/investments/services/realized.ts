import type { InvestmentLedger, RealizedTrade } from "../types";
import { positions } from "./ledger";
export type { RealizedTrade } from "../types";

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
