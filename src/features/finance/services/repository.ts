import { STORAGE_KEY } from "../config";
import { isUserProfile } from "@/features/settings/services/profile";
import type { FinanceState, Transaction } from "../types";
import { validIsoDate } from "./csv";
import { isFinancialAccount } from "@/features/accounts/services/accounts";
import { isInvestmentLedger } from "@/features/investments/services/ledger";
import { isDimeSaveLedger } from "@/features/accounts/services/kkp";
import { categoryCatalog, isCategoryState, resolveCategoryId } from "./categories";

/** Reject corrupted or incompatible backups before replacing personal records. */
export function isFinanceState(value: unknown): value is FinanceState {
  if (!value || typeof value !== "object") return false;
  const state = value as FinanceState;
  /** Accept exact nonnegative integer satang only. */
  const safeMoney = (amount: unknown) =>
    typeof amount === "number" && Number.isSafeInteger(amount) && amount >= 0;
  /** Reject impossible calendar dates rather than allowing Date rollover. */
  const safeDate = (date: unknown) => typeof date === "string" && validIsoDate(date);
  const validTransactions = (items: Transaction[]): boolean =>
    Array.isArray(items) &&
    items.every(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.description === "string" &&
        safeDate(item.date) &&
        safeMoney(item.amount) &&
        ["income", "expense", "investment", "transfer", "unclassified"].includes(item.kind) &&
        typeof item.categoryId === "string" &&
        typeof item.note === "string" &&
        typeof item.reviewed === "boolean" &&
        typeof item.accountId === "string" &&
        ["demo", "manual", "csv", "scb"].includes(item.source) &&
        (!item.direction || ["in", "out"].includes(item.direction)) &&
        (!item.bank ||
          (safeMoney(item.bank.debit) &&
            safeMoney(item.bank.credit) &&
            safeMoney(item.bank.balance) &&
            typeof item.bank.fileName === "string" &&
            typeof item.bank.fileHash === "string" &&
            Number.isInteger(item.bank.page) &&
            Number.isInteger(item.bank.row))),
    ) &&
    new Set(items.map((item) => item.id)).size === items.length;
  return (
    state.version === 1 &&
    (state.profile === undefined || isUserProfile(state.profile)) &&
    ["demo", "personal"].includes(state.mode) &&
    safeMoney(state.salary) &&
    safeMoney(state.openingBalance) &&
    isCategoryState(state) &&
    (state.categoryHierarchyVersion === undefined || state.categoryHierarchyVersion === 1) &&
    (state.dimeSave === undefined || isDimeSaveLedger(state.dimeSave)) &&
    (state.investmentLedger === undefined || isInvestmentLedger(state.investmentLedger)) &&
    (state.accounts === undefined ||
      (Array.isArray(state.accounts) &&
        state.accounts.length <= 4 &&
        state.accounts.every(isFinancialAccount) &&
        new Set(state.accounts.map((account) => account.id)).size === state.accounts.length)) &&
    validTransactions(state.transactions) &&
    (state.deletedTransactions === undefined ||
      (Array.isArray(state.deletedTransactions) &&
        state.deletedTransactions.every(
          (entry) =>
            entry &&
            typeof entry.id === "string" &&
            !!entry.id &&
            typeof entry.deletedAt === "string" &&
            Number.isFinite(Date.parse(entry.deletedAt)) &&
            validTransactions([entry.transaction]),
        ) &&
        new Set(state.deletedTransactions.map((entry) => entry.id)).size ===
          state.deletedTransactions.length)) &&
    Array.isArray(state.allocations) &&
    state.allocations.length > 0 &&
    state.allocations.every(
      (item) =>
        typeof item.id === "string" &&
        typeof item.label === "string" &&
        typeof item.color === "string" &&
        Number.isFinite(item.percent) &&
        item.percent >= 0 &&
        item.percent <= 100 &&
        Array.isArray(item.categoryIds) &&
        item.categoryIds.every((id) => typeof id === "string"),
    ) &&
    Array.isArray(state.goals) &&
    state.goals.every(
      (item) =>
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        safeMoney(item.target) &&
        item.target > 0 &&
        safeMoney(item.saved) &&
        safeDate(item.deadline) &&
        typeof item.color === "string" &&
        typeof item.icon === "string",
    ) &&
    Array.isArray(state.holdings) &&
    state.holdings.every(
      (item) =>
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.symbol === "string" &&
        typeof item.assetClass === "string" &&
        safeMoney(item.cost) &&
        safeMoney(item.value) &&
        safeDate(item.updatedAt) &&
        typeof item.color === "string",
    ) &&
    Array.isArray(state.rules) &&
    state.rules.every(
      (item) =>
        typeof item.description === "string" &&
        typeof item.categoryId === "string" &&
        ["income", "expense", "investment", "transfer", "unclassified"].includes(item.kind),
    ) &&
    (!state.statements ||
      (Array.isArray(state.statements) &&
        state.statements.every(
          (statement) =>
            typeof statement.id === "string" &&
            typeof statement.fileName === "string" &&
            typeof statement.fileHash === "string" &&
            safeDate(statement.periodStart) &&
            safeDate(statement.periodEnd) &&
            safeMoney(statement.openingBalance) &&
            safeMoney(statement.closingBalance) &&
            safeMoney(statement.debit) &&
            safeMoney(statement.credit) &&
            Number.isInteger(statement.rows) &&
            Number.isInteger(statement.pages) &&
            !!statement.checks &&
            Object.values(statement.checks).every((value) => typeof value === "boolean"),
        ))) &&
    [
      ...state.transactions.map((t) => t.categoryId),
      ...(state.deletedTransactions ?? []).map((e) => e.transaction.categoryId),
      ...state.rules.map((r) => r.categoryId),
      ...state.allocations.flatMap((a) => a.categoryIds),
    ].every(
      (id) =>
        !id.startsWith("custom-") ||
        categoryCatalog(state).some((c) => c.id === resolveCategoryId(id, state)),
    )
  );
}

/** Read browser-local data; malformed values raise instead of silently disappearing. */
export function loadFinanceState(): FinanceState | null {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (!isFinanceState(value))
    throw new Error("ข้อมูลที่บันทึกไว้มีรูปแบบไม่ถูกต้อง กรุณากู้คืนจากไฟล์สำรอง");
  return value;
}

/** Persist only validated, version-compatible data; surface quota or privacy errors. */
export function saveFinanceState(state: FinanceState): void {
  if (!isFinanceState(state)) throw new Error("ข้อมูลไม่ผ่านการตรวจสอบ จึงยังไม่ได้บันทึก");
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Download an in-memory document without uploading its contents anywhere. */
export function downloadFile(filename: string, content: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
