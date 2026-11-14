import type { InvestmentLedger, FxQuote } from "../types";
import { entryKey } from "./ledger";
import { isReferenceFx } from "./fx-quote";
export const FX_URL = "https://api.frankfurter.dev/v2/providers/ecb/rate/usd/thb";
export function displayFx(ledger: InvestmentLedger): FxQuote | undefined {
  return ledger.fxMode === "manual" ? ledger.manualFx : ledger.referenceFx;
}
/** Only a public currency pair leaves the device; portfolio values remain local. */
export async function fetchReferenceFx(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(10000);
  const response = await fetch(FX_URL, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials: "omit",
  });
  if (!response.ok) throw new Error("FX unavailable");
  const data = await response.json();
  const quote = {
    usdThb: data.rate,
    date: data.date,
    fetchedAt: new Date().toISOString(),
    source: "ECB via Frankfurter" as const,
  };
  if (data.base !== "USD" || data.quote !== "THB" || !isReferenceFx(quote))
    throw new Error("Invalid FX quote");
  return quote;
}
export function dualCurrency(value: number, currency: string, fx?: FxQuote) {
  if (currency === "USD") return { thb: fx ? value * fx.usdThb : undefined, usd: value };
  if (currency === "THB") return { thb: value, usd: fx ? value / fx.usdThb : undefined };
  return null;
}
/** Correct a mistaken import label, not an FX transaction: amounts, dates and identities survive. */
export function relabelLedgerCurrency(
  ledger: InvestmentLedger,
  from: string,
  to: string,
): InvestmentLedger {
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to)
    throw new Error("Invalid currency");
  if (
    ledger.entries.some((e) => e.currency === to) ||
    ledger.assets.some((a) => a.currency === to) ||
    ledger.openingCash?.[to] !== undefined
  )
    throw new Error("Target currency already contains records");
  function sourceKey(key: string | undefined) {
    if (!key) return undefined;
    try {
      const original = JSON.parse(key);
      if (Array.isArray(original) && original.length === 7 && original[6] === from) {
        original[6] = to;
        return JSON.stringify(original);
      }
    } catch {}
    return key;
  }
  const entries = ledger.entries.map((e) =>
    e.currency === from
      ? {
          ...e,
          currency: to,
          sourceKey: sourceKey(e.sourceKey) ?? entryKey({ ...e, currency: to }),
        }
      : e,
  );
  const openingCash = { ...ledger.openingCash };
  if (openingCash[from] !== undefined) {
    openingCash[to] = openingCash[from];
    delete openingCash[from];
  }
  return {
    ...ledger,
    entries,
    assets: ledger.assets.map((a) => (a.currency === from ? { ...a, currency: to } : a)),
    ...(ledger.openingCash ? { openingCash } : {}),
  };
}
