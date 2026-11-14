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

/** Derived closing-execution breakdown; never persisted as additional cash or income. */
export interface RealizedTrade {
  entryId: string;
  symbol: string;
  currency: string;
  time: string;
  quantity: number;
  price: number;
  positionSide: "long" | "short";
  netProceeds: number;
  costBasis?: number;
  profit?: number;
  closingFee: number;
  reviewRequired: boolean;
}

export interface InvestmentLedger {
  displayThb?: boolean;
  fxMode?: "auto" | "manual";
  manualFx?: FxQuote & { source: "Manual" };
  /** Observed broker/platform totals, never posted as cash or a trade. All amounts USD. */
  portfolioReference?: PortfolioReference;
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

export interface FxQuote {
  usdThb: number;
  date: string;
  fetchedAt: string;
  source: "ECB via Frankfurter" | "Manual";
}

export interface PortfolioReference {
  currency: "USD";
  capturedDate: string;
  source: string;
  cash: number;
  securities: number;
  realized: number;
  unrealized: number;
  dividends: number;
  note: string;
}
