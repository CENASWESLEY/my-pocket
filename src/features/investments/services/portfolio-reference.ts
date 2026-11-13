import { validIsoDate } from "@/features/finance/services/csv";
import type { PortfolioReference } from "../types";

/** A reference is evidence for comparison, never an adjustment to the investment journal. */
export function isPortfolioReference(value: unknown): value is PortfolioReference {
  if (!value || typeof value !== "object") return false;
  const r = value as PortfolioReference;
  return (
    r.currency === "USD" &&
    typeof r.capturedDate === "string" &&
    validIsoDate(r.capturedDate) &&
    typeof r.source === "string" &&
    r.source.trim().length > 0 &&
    r.source.length <= 100 &&
    typeof r.note === "string" &&
    r.note.length <= 2000 &&
    [r.cash, r.securities, r.realized, r.unrealized, r.dividends].every(
      (n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e12,
    ) &&
    r.securities >= 0
  );
}

export function referenceTotals(r: PortfolioReference) {
  return {
    ...r,
    value: r.cash + r.securities,
    cost: r.securities - r.unrealized,
    profit: r.realized + r.unrealized,
  };
}
