import type { InvestmentLedger } from "../types";
import { validIsoDate } from "@/features/finance/services/csv";
import type { FxQuote } from "../types";
function validQuote(value: unknown): value is FxQuote {
  if (!value || typeof value !== "object") return false;
  const q = value as FxQuote;
  return (
    Number.isFinite(q.usdThb) &&
    q.usdThb > 0 &&
    q.usdThb < 1e6 &&
    typeof q.date === "string" &&
    validIsoDate(q.date) &&
    typeof q.fetchedAt === "string" &&
    Number.isFinite(Date.parse(q.fetchedAt))
  );
}
export function isManualFx(value: unknown): value is NonNullable<InvestmentLedger["manualFx"]> {
  return validQuote(value) && value.source === "Manual";
}
export function manualFxQuote(usdThb: number, date: string, now = new Date().toISOString()) {
  const quote = { usdThb, date, fetchedAt: now, source: "Manual" as const };
  if (!isManualFx(quote)) throw new Error("Invalid manual exchange rate");
  return quote;
}
export function isReferenceFx(
  value: unknown,
): value is NonNullable<InvestmentLedger["referenceFx"]> {
  if (!value || typeof value !== "object") return false;
  const q = value as NonNullable<InvestmentLedger["referenceFx"]>;
  return (
    Number.isFinite(q.usdThb) &&
    q.usdThb > 0 &&
    q.usdThb < 1e6 &&
    typeof q.date === "string" &&
    validIsoDate(q.date) &&
    q.source === "ECB via Frankfurter" &&
    typeof q.fetchedAt === "string" &&
    Number.isFinite(Date.parse(q.fetchedAt))
  );
}
