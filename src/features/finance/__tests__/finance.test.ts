import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import { allocateSalary, dailyBalances, selectPeriod, summarize } from "../services/calculations";
import { exportCsv, importCsv, parseCsvRows, validIsoDate } from "../services/csv";
import { isFinanceState } from "../services/repository";
import { parseBaht } from "@/lib/format";
import type { Transaction } from "../types";
import { parseScbPages, suggestScbCategory } from "@/features/import/services/scb";

/** Construct isolated business fixtures in satang for accounting edge cases. */
function transaction(kind: Transaction["kind"], amount: number, date = "2026-10-01"): Transaction {
  return {
    id: `${kind}-${date}`,
    date,
    description: kind,
    amount,
    kind,
    categoryId: "uncategorized",
    note: "",
    reviewed: true,
    accountId: "test",
    source: "manual",
  };
}

test("income, consumption, investing, and internal transfers retain distinct accounting meanings", () => {
  const summary = summarize([
    transaction("income", 6000000),
    transaction("expense", 2850000),
    transaction("investment", 1500000),
    transaction("transfer", 900000),
  ]);
  assert.equal(summary.income, 6000000);
  assert.equal(summary.expenses, 2850000);
  assert.equal(summary.investment, 1500000);
  assert.equal(summary.netCashflow, 1650000);
});
test("carry prior cash forward and include the final day of a month", () => {
  const state = createEmptyState();
  state.openingBalance = 10000;
  state.transactions = [
    transaction("income", 5000, "2026-09-30"),
    transaction("expense", 2500, "2026-10-31"),
  ];
  const points = dailyBalances(state, { mode: "month", month: "2026-10" });
  assert.equal(points.length, 31);
  assert.equal(points[0].balance, 15000);
  assert.equal(points.at(-1)?.balance, 12500);
});
test("month and year filtering do not depend on locale or timezone", () => {
  const rows = [
    transaction("income", 100, "2025-10-01"),
    transaction("income", 200, "2026-10-01"),
    transaction("income", 300, "2026-11-01"),
  ];
  assert.equal(selectPeriod(rows, { mode: "month", month: "2026-10" }).length, 1);
  assert.equal(selectPeriod(rows, { mode: "year", month: "2026-10" }).length, 2);
});
test("money stays exact and rejects negative, exponential, or fractional satang input", () => {
  assert.equal(parseBaht("1,234.56"), 123456);
  assert.equal(parseBaht("0.01"), 1);
  for (const invalid of ["-1", "1e4", "12.345", "NaN", ""]) assert.equal(parseBaht(invalid), null);
});
test("allocation remainders preserve every satang", () => {
  const amounts = allocateSalary(10001, [30, 20, 25, 15, 10]);
  assert.equal(
    amounts.reduce((sum, amount) => sum + amount, 0),
    10001,
  );
});
test("CSV supports quoted commas and multiline notes; invalid dates are rejected", () => {
  assert.deepEqual(parseCsvRows('date,description\r\n2026-10-01,"ร้าน, กาแฟ\nสาขา A"'), [
    ["date", "description"],
    ["2026-10-01", "ร้าน, กาแฟ\nสาขา A"],
  ]);
  assert.equal(validIsoDate("2026-02-30"), false);
  assert.equal(validIsoDate("2024-02-29"), true);
  assert.throws(() => parseCsvRows('x,"unclosed'));
});
test("two legitimate identical CSV rows survive; subsequent import flags both for review", () => {
  const csv =
    "date,description,amount,type\n2026-10-01,Coffee,100,expense\n2026-10-01,Coffee,100,expense";
  const first = importCsv(csv, []);
  assert.equal(first.transactions.length, 2);
  assert.equal(first.duplicates, 0);
  const second = importCsv(csv, first.transactions);
  assert.equal(second.duplicates, 2);
  assert.equal(second.transactions.length, 2);
});
test("CSV rejects malformed headers and does not silently accept invalid rows", () => {
  assert.throws(() => importCsv("date,amount\n2026-01-01,100", []));
  const result = importCsv(
    "date,description,amount,type\n2026-02-30,Food,100,expense\n2026-02-28,Food,-100,expense",
    [],
  );
  assert.equal(result.errors.length, 2);
  assert.equal(result.transactions.length, 0);
});
test("exports neutralize spreadsheet formulas from user descriptions", () => {
  const csv = exportCsv([{ ...transaction("expense", 10000), description: "=SUM(A1:A2)" }]);
  assert.ok(csv.includes("'=SUM(A1:A2)"));
});
test("backup validation rejects corrupted money and duplicate transaction identities", () => {
  const state = createEmptyState();
  assert.equal(isFinanceState(state), true);
  assert.equal(isFinanceState({ ...state, salary: -1 }), false);
  const item = transaction("income", 100);
  assert.equal(isFinanceState({ ...state, transactions: [item, item] }), false);
});

test("unknown incoming bank transfers preserve cash without inventing income", () => {
  const item = { ...transaction("unclassified", 50000), direction: "in" as const };
  const result = summarize([item]);
  assert.equal(result.income, 0);
  assert.equal(result.bankIn, 50000);
  assert.equal(result.unclassifiedIn, 50000);
  assert.equal(result.netCashflow, 50000);
});

test("account-level outgoing transfers change bank cash but never consumption", () => {
  const item = { ...transaction("transfer", 50000), direction: "out" as const };
  const result = summarize([item]);
  assert.equal(result.expenses, 0);
  assert.equal(result.bankOut, 50000);
  assert.equal(result.netCashflow, -50000);
});

test("SCB parser checks amount, direction, page carry, totals, and item counts", () => {
  const pages = [
    "01/10/2026 - 31/10/2026\nBALANCE BROUGHT FORWARD) 1,000.00\n01/10/26 12:00 X2 ENET 100.00 900.00 DESC : Person transfer\nNOTE : -\nTOTAL AMOUNTS (Debit) 100.00\nTOTAL AMOUNTS (Credit) 0.00\nTOTAL ITEMS 1 0",
  ];
  const result = parseScbPages(pages, "fixture.pdf", "a".repeat(64));
  assert.equal(result.transactions[0].direction, "out");
  assert.equal(result.transactions[0].kind, "unclassified");
  assert.equal(result.statement.closingBalance, 90000);
  assert.throws(() =>
    parseScbPages([pages[0].replace("100.00 900.00", "100.00 950.00")], "bad.pdf", "a".repeat(64)),
  );
  assert.throws(() =>
    parseScbPages(
      [pages[0].replace("TOTAL ITEMS 1 0", "TOTAL ITEMS 2 0")],
      "bad.pdf",
      "a".repeat(64),
    ),
  );
});

test("wallet topups and loan notes are not classified as consumer spending", () => {
  assert.equal(suggestScbCategory("SIPS TRUE MONEY CO.,LTD.", "", false).kind, "unclassified");
  assert.equal(suggestScbCategory("โอนไปบัญชี", "ยืมเงิน", false).categoryId, "loans");
});
