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
  cashFlow?: "external" | "fx";
}

export interface InvestmentAsset {
  symbol: string;
  currency: string;
  name: string;
  note: string;
  price?: number;
  priceDate?: string;
  reviewRequired?: boolean;
  reviewReason?: string;
}

export interface InvestmentLedger {
  referenceFx?: { usdThb: number; date: string; fetchedAt: string; source: "ECB via Frankfurter" };
  /** Omitted in old backups: retain their weighted-average calculation. */
  costMethod?: "average" | "fifo";
  positionMode?: "signed" | "long-only";
  dimeBankDescriptions?: string[];
  fundingLinks?: { bankTransactionId: string; entryId: string }[];
  openingCash?: Record<string, number>;
  entries: InvestmentEntry[];
  assets: InvestmentAsset[];
}
