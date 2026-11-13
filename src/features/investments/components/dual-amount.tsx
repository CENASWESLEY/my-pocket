"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { InvestmentLedger } from "../types";
import { dualCurrency } from "../services/fx";
const QuoteContext = createContext<{ quote?: InvestmentLedger["referenceFx"]; showThb: boolean }>({
  showThb: false,
});
export function InvestmentCurrency({
  quote,
  showThb = false,
  children,
}: {
  quote?: InvestmentLedger["referenceFx"];
  showThb?: boolean;
  children: ReactNode;
}) {
  return <QuoteContext value={{ quote, showThb }}>{children}</QuoteContext>;
}
export function DualAmount({
  value,
  currency,
  hidden = false,
  nativeDigits = 2,
}: {
  value: number | undefined;
  currency: string;
  hidden?: boolean;
  nativeDigits?: number;
}) {
  const { quote, showThb } = useContext(QuoteContext);
  const format = (v: number | undefined, c: string) =>
    v === undefined
      ? "—"
      : hidden
        ? "••••"
        : new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: c,
            currencyDisplay: "narrowSymbol",
            minimumFractionDigits: 2,
            maximumFractionDigits: c === "USD" ? nativeDigits : 2,
          }).format(Math.abs(v) < 0.5 * 10 ** -(c === "USD" ? nativeDigits : 2) ? 0 : v);
  if (value === undefined) return <span>—</span>;
  const pair = dualCurrency(value, currency, quote);
  return (
    <span className="dual-amount">
      <span>
        {format(value, currency)} <span className="amount-unit">{currency}</span>
      </span>
      {showThb && currency === "USD" && pair?.thb !== undefined && (
        <small>≈ {format(pair.thb, "THB")} THB</small>
      )}
    </span>
  );
}
