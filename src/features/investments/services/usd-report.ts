import type { InvestmentLedger } from "../types";
import { entryKey, portfolioSummary, positions } from "./ledger";
import { relabelLedgerCurrency } from "./fx";
import { referenceTotals } from "./portfolio-reference";

/** Only the original untagged, all-THB CSV import is eligible. Real bank/FX cash stays native. */
export function normalizeLegacyUsdLedger(ledger: InvestmentLedger): InvestmentLedger {
  if (
    !ledger.entries.length ||
    ledger.entries.some((e) => e.currency !== "THB" || e.cashFlow || e.sourceKey !== entryKey(e)) ||
    ledger.assets.some((a) => a.currency !== "THB") ||
    Object.entries(ledger.openingCash ?? {}).some(([c, n]) => c !== "THB" || n !== 0)
  )
    return ledger;
  return relabelLedgerCurrency(ledger, "THB", "USD");
}

/** USD accounting is invariant under display FX and observed platform snapshots. */
export function usdPortfolioReport(ledger: InvestmentLedger) {
  const stats = portfolioSummary(ledger, "USD");
  const open = positions(ledger).filter((p) => p.currency === "USD" && p.quantity !== 0);
  const missingPrices = open.filter((p) => p.valuationSource !== "recorded");
  const priceDates = [...new Set(open.flatMap((p) => (p.priceDate ? [p.priceDate] : [])))].sort();
  const provisional = stats.partial || stats.hasShortHistory || stats.minCash < -0.005;
  const valued = !missingPrices.length && !stats.unpriced;
  const observed = ledger.portfolioReference
    ? referenceTotals(ledger.portfolioReference)
    : undefined;
  const computed = {
    value: stats.value,
    cash: stats.cash,
    securities: stats.securities,
    cost: stats.cost,
    realized: stats.realizedIncludingIncome,
    unrealized: stats.unrealized,
    dividends: stats.dividends,
    profit: stats.profit,
  };
  return {
    stats,
    open,
    missingPrices,
    priceDates,
    provisional,
    valuationEstimated: !valued || stats.reviewRequired,
    // Missing market marks must never masquerade as current market profit.
    markedValue: valued && !stats.reviewRequired ? stats.value : undefined,
    markedUnrealized: valued && !stats.reviewRequired ? stats.unrealized : undefined,
    observed,
    computed,
    differences: observed
      ? (Object.fromEntries(
          (Object.keys(computed) as Array<keyof typeof computed>).map((k) => [
            k,
            computed[k] - observed[k],
          ]),
        ) as typeof computed)
      : undefined,
  };
}
