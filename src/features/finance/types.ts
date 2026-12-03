/** Supported business meanings; transfers never become consumption implicitly. */
export type TransactionKind = "income" | "expense" | "investment" | "transfer" | "unclassified";
export type Theme = "light" | "dark";
export type Section =
  | "overview"
  | "accounts"
  | "transactions"
  | "analytics"
  | "budget"
  | "goals"
  | "investments"
  | "import"
  | "settings";
export type PeriodMode = "month" | "year" | "all";

/** Monetary values use integer satang throughout calculations and persistence. */
export interface Transaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  kind: TransactionKind;
  categoryId: string;
  note: string;
  reviewed: boolean;
  accountId: string;
  source: "demo" | "manual" | "csv" | "scb";
  direction?: "in" | "out";
  classificationReason?: string;
  bank?: BankRecord;
  original?: { date: string; description: string; amount: number };
  fingerprint?: string;
  updatedAt?: string;
}

export interface Category {
  parentId?: string;
  id: string;
  label: string;
  color: string;
  icon: string;
  labelEn?: string;
  kind: TransactionKind;
}
export interface Allocation {
  id: string;
  label: string;
  percent: number;
  color: string;
  categoryIds: string[];
}
export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline: string;
  color: string;
  icon: string;
}
export interface Holding {
  id: string;
  name: string;
  symbol: string;
  assetClass: string;
  cost: number;
  value: number;
  updatedAt: string;
  color: string;
}
export interface CategoryRule {
  description: string;
  categoryId: string;
  kind: TransactionKind;
}

/** A dated account valuation, independent of transaction edits and investment holdings. */
export interface AccountSnapshot {
  balance: number;
  asOf: string;
  estimated: boolean;
  cash?: number;
  assets?: number;
}

/** Private account metadata; never seeded with a real person's numbers in source. */
export interface FinancialAccount {
  id: "scb-main" | "dime-main" | "dime-usd" | "dime-assets";
  provider: "scb" | "dime";
  name: string;
  number: string;
  snapshot?: AccountSnapshot;
  entries?: AccountAdjustment[];
  purpose?: "save" | "usd" | "assets";
}
export interface AccountAdjustment {
  id: string;
  date: string;
  direction: "in" | "out";
  amount: number;
  note: string;
  includedInSnapshot?: boolean;
}

/** Versioned aggregate persisted through the repository, separate from UI state. */
export interface UserProfile {
  name: string;
  /** Resized and cropped local raster image; absent means the original profile photo. */
  avatar?: string;
}

export interface FinanceState {
  version: 1;
  profile?: UserProfile;
  mode: "demo" | "personal";
  transactions: Transaction[];
  /** Shared category definitions. Transactions and rules reference stable IDs only. */
  categories?: Category[];
  categoryHierarchyVersion?: 1;
  deletedCategories?: {
    category: Category;
    replacementId: string;
    deletedAt: string;
    cascadeRootId?: string;
  }[];
  deletedTransactions?: { id: string; transaction: Transaction; deletedAt: string }[];
  salary: number;
  openingBalance: number;
  allocations: Allocation[];
  goals: Goal[];
  holdings: Holding[];
  investmentLedger?: import("@/features/investments/types").InvestmentLedger;
  rules: CategoryRule[];
  statements?: StatementRecord[];
  accounts?: FinancialAccount[];
  dimeSave?: import("@/features/accounts/services/kkp").DimeSaveLedger;
}

/** Immutable bank provenance, kept apart from editable financial classifications. */
export interface BankRecord {
  debit: number;
  credit: number;
  balance: number;
  time: string | null;
  code: string | null;
  channel: string;
  fileName: string;
  fileHash: string;
  page: number;
  row: number;
}

/** Per-file reconciliation results; no passwords or decrypted document bytes are stored. */
export interface StatementRecord {
  id: string;
  fileName: string;
  fileHash: string;
  periodStart: string;
  periodEnd: string;
  pages: number;
  rows: number;
  debitCount: number;
  creditCount: number;
  debit: number;
  credit: number;
  openingBalance: number;
  closingBalance: number;
  checks: Record<string, boolean>;
}

export interface Period {
  mode: PeriodMode;
  month: string;
}
export interface Summary {
  income: number;
  expenses: number;
  investment: number;
  netCashflow: number;
  pending: number;
  bankIn: number;
  bankOut: number;
  unclassifiedIn: number;
  unclassifiedOut: number;
}
export interface DailyBalance {
  day: string;
  balance: number;
  income: number;
  expense: number;
  label: string;
}
export interface ImportResult {
  transactions: Transaction[];
  errors: string[];
  duplicates: number;
}
