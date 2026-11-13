"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { InvestmentLedger } from "../types";
import { dualCurrency } from "../services/fx";
const QuoteContext = createContext<InvestmentLedger["referenceFx"]>(undefined);
export function InvestmentCurrency({
  quote,
  children,
}: {
  quote?: InvestmentLedger["referenceFx"];
  children: ReactNode;
}) {
  return <QuoteContext value={quote}>{children}</QuoteContext>;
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
  const fx = useContext(QuoteContext);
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
  const pair = dualCurrency(value, currency, fx);
  if (!pair) return <span>{format(value, currency)}</span>;
  return (
    <span className="dual-amount">
      <span>{format(pair.thb, "THB")}</span>
      <small>
        {format(pair.usd, "USD")}
        {" USD"}
      </small>
    </span>
  );
}
