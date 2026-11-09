/** Broker amounts remain in their explicit native currency, separate from bank satang. */
export interface InvestmentEntry {
  id: string;
  symbol: string;
  side: "Buy" | "Sell" | "Opening" | "Dividend" | "Deposit" | "Withdrawal";
  quantity: number;
  price: number;
  commission: number;
  time: string;
  currency: string;
  note: string;
  sourceKey?: string;
}

export interface InvestmentAsset {
  symbol: string;
  currency: string;
  name: string;
  note: string;
  price?: number;
  priceDate?: string;
}

export interface InvestmentLedger {
  positionMode?: "signed" | "long-only";
  openingCash?: Record<string, number>;
  entries: InvestmentEntry[];
  assets: InvestmentAsset[];
}
