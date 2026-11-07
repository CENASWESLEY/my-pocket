/** Supported business meanings; transfers never become consumption implicitly. */
export type TransactionKind = "income" | "expense" | "investment" | "transfer";
export type Theme = "light" | "dark";
export type Section =
  | "overview"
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
  source: "demo" | "manual" | "csv";
  original?: { date: string; description: string; amount: number };
  fingerprint?: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  label: string;
  color: string;
  icon: string;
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

/** Versioned aggregate persisted through the repository, separate from UI state. */
export interface FinanceState {
  version: 1;
  mode: "demo" | "personal";
  transactions: Transaction[];
  salary: number;
  openingBalance: number;
  allocations: Allocation[];
  goals: Goal[];
  holdings: Holding[];
  rules: CategoryRule[];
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
